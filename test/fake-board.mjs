// A simulated board. Options give it one fault.
import { createHash } from "node:crypto";
import { BoardFault, FLASH_SIZE } from "../src/inspect.js";

export function fakeBoard({ chip = "ESP32-D0WD-V3 (revision 3)", size = "4MB", fuses = {}, realSize = FLASH_SIZE, eraseWorks = true, unplugOnWrite = false } = {}) {
  const flash = Buffer.alloc(FLASH_SIZE, 0x5a);
  const md5 = (a, n) => createHash("md5").update(flash.subarray(a, a + n)).digest("hex");
  return {
    flash, calls: [],
    mac: async () => "aa:bb:cc:00:11:22", chip: async () => chip, flashId: async () => "68/4016", flashSize: async () => size,
    readReg: async (a) => fuses[a] ?? 0,
    async write(files) {
      this.calls.push("write");
      if (unplugOnWrite) throw new Error("The device has been lost.");
      for (const { address, data } of files) {
        flash.set(data, address);
        if (realSize < FLASH_SIZE) flash.copy(flash, 0, realSize, realSize * 2); // addresses wrap around
        if (md5(address, data.length) !== createHash("md5").update(data).digest("hex")) throw new BoardFault("The memory did not keep the data written to it.");
      }
    },
    async erase() { this.calls.push("erase"); if (eraseWorks) flash.fill(0xff); },
    md5: async (a, n) => md5(a, n),
  };
}
