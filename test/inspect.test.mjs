import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { FIRMWARE, loadFirmware, sha256 } from "../src/firmware.js";
import { BLANK_MD5, FLASH_SIZE, inspect, testPattern } from "../src/inspect.js";
import { add, earlierNote, earlierPass, toCsv, wasFlashed } from "../src/records.js";
import { fakeBoard } from "./fake-board.mjs";

const E = 0x3ff5a000;

test("the blank checksum is that of 4 MB of 0xFF", () => {
  assert.equal(createHash("md5").update(Buffer.alloc(FLASH_SIZE, 0xff)).digest("hex"), BLANK_MD5);
});

test("every page of the pattern is different", () => {
  const p = Buffer.from(testPattern());
  assert.equal(new Set(Array.from({ length: FLASH_SIZE / 256 }, (_, i) => p.toString("latin1", i * 256, i * 256 + 256))).size, FLASH_SIZE / 256);
});

test("a good board passes and is left blank", async () => {
  const b = fakeBoard();
  const r = await inspect(b);
  assert.deepEqual([r.result, r.fuses, r.pattern, r.erase, r.firmware], ["PASS", "PASS", "PASS", "PASS", ""]);
  assert.ok(b.flash.every((x) => x === 0xff));
});

test("firmware is written at its addresses after the test", async () => {
  const b = fakeBoard();
  const firmware = FIRMWARE.files.map(({ address }, i) => ({ address, data: new Uint8Array(100).fill(i + 1) }));
  assert.equal((await inspect(b, { firmware })).result, "PASS");
  assert.deepEqual(b.calls, ["write", "erase", "write"]);
  assert.deepEqual([0x1000, 0x8000, 0xd000, 0x10000].map((a) => b.flash[a]), [1, 2, 3, 4]);
});

for (const [name, options, reason] of [
  ["a wrong chip", { chip: "ESP32-S3" }, /Wrong chip/],
  ["a single-core chip", { chip: "ESP32-S0WD-V3 (revision 3)" }, /Wrong chip/],
  ["a wrong memory size", { size: "2MB" }, /Wrong memory size/],
  ["an unknown memory size", { size: "" }, /Wrong memory size/],
  ["flash encryption", { fuses: { [E]: 1 << 20 } }, /FLASH_CRYPT_CNT/],
  ["disabled downloads", { fuses: { [E]: 1 << 27 } }, /UART_DOWNLOAD_DIS/],
  ["read-protected keys", { fuses: { [E]: 1 << 16 } }, /RD_DIS/],
  ["secure boot", { fuses: { [E + 0x18]: 1 << 5 } }, /ABS_DONE_1/],
  ["disabled JTAG", { fuses: { [E + 0x18]: 1 << 6 } }, /JTAG_DISABLE/],
  ["a stored key", { fuses: { [E + 0x38 + 28]: 0x80000000 | 0 } }, /BLOCK1/],
  ["anti-rollback", { fuses: { [E + 0x88]: 1 } }, /SECURE_VERSION/],
  ["less memory than reported", { realSize: FLASH_SIZE / 2 }, /did not keep/],
  ["an erase that does nothing", { eraseWorks: false }, /not blank/],
]) test(`${name} fails`, async () => {
  const b = fakeBoard(options);
  const r = await inspect(b);
  assert.equal(r.result, "FAIL");
  assert.match(r.reason, reason);
  if (/chip|size|locked/.test(r.reason)) assert.deepEqual(b.calls, [], "nothing may be written");
});

test("a lost connection asks to try again, and is not a failed board", async () => {
  const r = await inspect(fakeBoard({ unplugOnWrite: true }));
  assert.deepEqual([r.result, r.fuses, r.pattern], ["RETRY", "PASS", ""]);
});

test("changed firmware is refused", async () => {
  const data = new Uint8Array([1, 2, 3]);
  const ok = { files: [{ name: "a", address: 0, sha256: await sha256(data) }] };
  assert.equal((await loadFirmware(async () => data, ok)).length, 1);
  await assert.rejects(loadFirmware(async () => new Uint8Array([1, 2, 4]), ok), /damaged/);
});

test("records are kept, found by address and exported", () => {
  const m = new Map();
  const store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  add({ mac: "aa", result: "RETRY" }, store);
  assert.equal(earlierPass("aa", store), undefined);
  add({ mac: "aa", result: "PASS", tester: 'A "B", C', order: "=1+1" }, store);
  assert.equal(earlierPass("aa", store).result, "PASS");
  add({ mac: "aa", result: "FAIL", item: "KZ-00025" }, store);
  assert.equal(wasFlashed("aa", store), false);
  add({ mac: "aa", result: "PASS", item: "KZ-00025" }, store);
  add({ mac: "aa", result: "PASS", item: "KZ-00024" }, store);
  assert.equal(wasFlashed("aa", store), true);
  assert.equal(wasFlashed("bb", store), false);
  assert.match(toCsv([{ tester: 'A "B", C', order: "=1+1" }]), /'=1\+1,"A ""B"", C"/);
});

test("changing between blank and flashed is expected, and repeating a test is not", () => {
  const time = "2026-12-30T20:00:00Z";
  assert.equal(earlierNote(undefined, "KZ-00025"), "");
  assert.match(earlierNote({ item: "KZ-00024", time }, "KZ-00025"), /^Tested before on .*, as expected\.$/);
  assert.match(earlierNote({ item: "KZ-00025", time }, "KZ-00024"), /as expected/);
  for (const [before, now] of [["KZ-00024", "KZ-00024"], ["KZ-00025", "KZ-00025"]]) {
    assert.match(earlierNote({ item: before, time }, now), /already passed .* hold box/);
  }
});
