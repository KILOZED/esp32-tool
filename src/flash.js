// Flashing for customers: no test pattern, and every board that can run the firmware is accepted.
import { BoardFault, lockedFuses } from "./inspect.js";

const BIG_ENOUGH = ["4MB", "8MB", "16MB", "32MB"];
const BLOCKS_FIRMWARE = ["FLASH_CRYPT_CNT", "ABS_DONE_0", "ABS_DONE_1"];

// Returns { result: "DONE" | "WRONG" | "RETRY", reason }.
export async function flash(board, firmware, { onStep = () => {}, onProgress = () => {} } = {}) {
  try {
    onStep("Checking your ESP32");
    const chip = await board.chip();
    if (!/^ESP32-D0WD/.test(chip)) throw new BoardFault(`This is a different kind of ESP32 (${chip || "unknown"}). The carrier needs an ESP32-WROOM-32 board.`);
    const size = await board.flashSize();
    if (!BIG_ENOUGH.includes(size)) throw new BoardFault(`This ESP32 doesn't have enough memory (${size || "unknown size"}). It needs 4 MB.`);
    if ((await lockedFuses(board)).some((name) => BLOCKS_FIRMWARE.includes(name))) throw new BoardFault("This ESP32 was locked by an earlier owner or program, so it can't run other firmware.");
    onStep("Erasing");
    await board.erase();
    onStep("Writing the firmware");
    await board.write(firmware, onProgress);
    return { result: "DONE", reason: "" };
  } catch (e) {
    return { result: e instanceof BoardFault ? "WRONG" : "RETRY", reason: e.message || String(e) };
  }
}
