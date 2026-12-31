import assert from "node:assert/strict";
import test from "node:test";
import { flash } from "../src/flash.js";
import { fakeBoard } from "./fake-board.mjs";

const E = 0x3ff5a000;
const firmware = [{ address: 0x1000, data: new Uint8Array(100).fill(7) }];

for (const size of ["4MB", "16MB"]) test(`a used board with ${size} is erased and flashed`, async () => {
  const b = fakeBoard({ size });
  assert.equal((await flash(b, firmware)).result, "DONE");
  assert.deepEqual(b.calls, ["erase", "write"]);
  assert.equal(b.flash[0x1000], 7);
  assert.equal(b.flash[0], 0xff);
});

test("a lock that does not affect the firmware is accepted", async () => {
  assert.equal((await flash(fakeBoard({ fuses: { [E + 0x18]: 1 << 6 } }), firmware)).result, "DONE");
});

for (const [name, options] of [
  ["another chip", { chip: "ESP32-C3" }], ["too little memory", { size: "2MB" }], ["an unknown memory size", { size: "" }],
  ["flash encryption", { fuses: { [E]: 1 << 20 } }], ["secure boot", { fuses: { [E + 0x18]: 1 << 4 } }],
]) test(`${name} is refused before anything is erased`, async () => {
  const b = fakeBoard(options);
  assert.equal((await flash(b, firmware)).result, "WRONG");
  assert.deepEqual(b.calls, []);
});

test("a lost connection can be tried again", async () => {
  assert.equal((await flash(fakeBoard({ unplugOnWrite: true }), firmware)).result, "RETRY");
});
