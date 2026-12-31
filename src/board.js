// The connection to a board, through Espressif's esptool-js and the browser's Web Serial.
import { ESPLoader, Transport } from "@espressif/esptool-js";
import { BoardFault } from "./inspect.js";

const CP2102 = { usbVendorId: 0x10c4, usbProductId: 0xea60 };

// Silicon Labs, WCH, FTDI and Prolific: the USB chips found on ESP32 boards that customers may have.
export const COMMON_USB_CHIPS = [0x10c4, 0x1a86, 0x0403, 0x067b].map((usbVendorId) => ({ usbVendorId }));

// With `reuse`, a board plugged into a port that was allowed before is used without asking again.
// Without filters, the browser lists every serial device.
export async function choosePort({ filters = [CP2102], reuse = true } = {}) {
  if (reuse) {
    const known = (await navigator.serial.getPorts()).filter((p) => p.connected !== false && p.getInfo().usbVendorId === CP2102.usbVendorId);
    if (known.length === 1) return known[0];
  }
  return navigator.serial.requestPort(filters ? { filters } : {});
}

export async function openBoard(port, log = () => {}) {
  const transport = new Transport(port, false);
  // 230400 baud was reliable on real boards; 460800 and above failed. If it fails, esptool-js
  // falls back to 115200 by itself.
  const loader = new ESPLoader({
    transport, baudrate: 230400, romBaudrate: 115200,
    terminal: { clean() {}, writeLine: log, write: log },
  });
  try {
    await loader.main();
  } catch (e) {
    await transport.disconnect().catch(() => {});
    throw e;
  }
  const hex = (n) => n.toString(16).padStart(2, "0");
  return {
    mac: () => loader.chip.readMac(loader),
    chip: () => loader.chip.CHIP_NAME === "ESP32" ? loader.chip.getChipDescription(loader) : loader.chip.CHIP_NAME,
    flashId: async () => {
      const id = await loader.readFlashId();
      return `${hex(id & 0xff)}/${hex((id >> 8) & 0xff)}${hex((id >> 16) & 0xff)}`;
    },
    flashSize: async () => (await loader.detectFlashSize()) ?? "",
    readReg: (address) => loader.readReg(address),
    erase: () => loader.eraseFlash(),
    md5: (address, size) => loader.flashMd5sum(address, size),
    // esptool-js compares a checksum read from the chip after writing each file.
    write: async (files, onProgress = () => {}) => {
      const total = files.reduce((n, f) => n + f.data.length, 0);
      const before = files.map((_, i) => files.slice(0, i).reduce((n, f) => n + f.data.length, 0));
      try {
        await loader.writeFlash({
          fileArray: files.map(({ address, data }) => ({ address, data })),
          flashMode: "keep", flashFreq: "keep", flashSize: "keep", eraseAll: false, compress: true,
          reportProgress: (i, written) => onProgress(Math.min(1, (before[i] + written) / total)),
        });
      } catch (e) {
        if (/MD5 of file does not match/.test(e.message)) throw new BoardFault("The memory did not keep the data written to it.");
        throw e;
      }
    },
    restart: () => loader.after("hard_reset"),
    close: () => transport.disconnect(),
  };
}
