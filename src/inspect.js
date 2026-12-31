// The test of an ESP32 development board, KZ-00024. No browser or USB code here, so that it can be
// tested without a board. `board` is the interface in board.js. eFuses are only read, never burned.
//
// It makes the same checks as tools/esp32_intake.py in KILOZED/zx-wespi-carrier, and also checks
// the chip type.

export const FLASH_SIZE = 4 * 1024 * 1024;
export const BLANK_MD5 = "2b7a70fa59f8173635bcbe956bad56c6"; // 4 MB of 0xFF
const EFUSE = 0x3ff5a000;

// The board itself is faulty or wrong. Any other error is a connection problem.
export class BoardFault extends Error {}

export const STEPS = {
  identify: "Identify the chip and its memory",
  fuses: "Check that the chip is not locked",
  pattern: "Fill the whole memory with a test pattern",
  erase: "Erase it and confirm that it is blank",
  firmware: "Load the firmware and verify it",
};

// Every 256-byte page holds its own random 16 bytes, repeated: pages differ, so a flash smaller
// than it reports is caught, but the data compresses well and transfers quickly.
export function testPattern(size = FLASH_SIZE) {
  const out = new Uint8Array(size);
  const seed = new Uint8Array(size / 16);
  for (let i = 0; i < seed.length; i += 65536) crypto.getRandomValues(seed.subarray(i, i + 65536));
  for (let page = 0; page < size / 256; page++) {
    const bytes = seed.subarray(page * 16, page * 16 + 16);
    for (let i = 0; i < 16; i++) out.set(bytes, page * 256 + i * 16);
  }
  return out;
}

export async function lockedFuses(board) {
  const word = async (offset) => (await board.readReg(EFUSE + offset)) >>> 0;
  const found = [];
  const w0 = await word(0x00);
  const w6 = await word(0x18);
  if ((w0 >>> 16) & 0xf) found.push("RD_DIS");
  if ((w0 >>> 20) & 0x7f) found.push("FLASH_CRYPT_CNT");
  if ((w0 >>> 27) & 1) found.push("UART_DOWNLOAD_DIS");
  ["ABS_DONE_0", "ABS_DONE_1", "JTAG_DISABLE", "DISABLE_DL_ENCRYPT", "DISABLE_DL_DECRYPT", "DISABLE_DL_CACHE"]
    .forEach((name, i) => { if ((w6 >>> (4 + i)) & 1) found.push(name); });
  for (const [name, base] of [["BLOCK1", 0x38], ["BLOCK2", 0x58]]) {
    let used = 0;
    for (let i = 0; i < 8; i++) used |= await word(base + 4 * i);
    if (used) found.push(name);
  }
  if (await word(0x88)) found.push("SECURE_VERSION");
  return found;
}

// Returns { result: "PASS" | "FAIL" | "RETRY", reason, ...details }. `firmware` is the output of
// loadFirmware(), or null to leave the board blank.
export async function inspect(board, { firmware = null, onStep = () => {}, onProgress = () => {} } = {}) {
  const r = { result: "RETRY", reason: "", mac: "", chip: "", flashSize: "", flashId: "", fuses: "", pattern: "", erase: "", firmware: "" };
  try {
    onStep("identify");
    r.mac = await board.mac();
    r.chip = await board.chip();
    r.flashId = await board.flashId();
    r.flashSize = await board.flashSize();
    if (!/^ESP32-D0WD/.test(r.chip)) throw new BoardFault(`Wrong chip: ${r.chip || "unknown"}.`);
    if (r.flashSize !== "4MB") throw new BoardFault(`Wrong memory size: ${r.flashSize || "unknown"} instead of 4MB.`);

    onStep("fuses");
    r.fuses = "FAIL";
    const locked = await lockedFuses(board);
    if (locked.length) throw new BoardFault(`The chip was locked or changed before: ${locked.join(", ")}.`);
    r.fuses = "PASS";

    onStep("pattern");
    r.pattern = "FAIL";
    await board.write([{ address: 0, data: testPattern() }], onProgress);
    r.pattern = "PASS";

    onStep("erase");
    r.erase = "FAIL";
    await board.erase();
    if (await board.md5(0, FLASH_SIZE) !== BLANK_MD5) throw new BoardFault("The memory is not blank after erasing.");
    r.erase = "PASS";

    if (firmware) {
      onStep("firmware");
      r.firmware = "FAIL";
      await board.write(firmware, onProgress);
      r.firmware = "PASS";
    }
    r.result = "PASS";
    onStep(null);
  } catch (e) {
    r.result = e instanceof BoardFault ? "FAIL" : "RETRY";
    r.reason = e.message || String(e);
    // An interrupted check is neither passed nor failed.
    if (r.result === "RETRY") for (const k of ["fuses", "pattern", "erase", "firmware"]) if (r[k] === "FAIL") r[k] = "";
  }
  return r;
}
