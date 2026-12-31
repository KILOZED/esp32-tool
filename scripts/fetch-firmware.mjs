// Downloads the approved firmware release into firmware/ and checks it.
import { mkdir, writeFile } from "node:fs/promises";
import { FIRMWARE, loadFirmware } from "../src/firmware.js";

const files = await loadFirmware(async (name) => {
  const res = await fetch(FIRMWARE.download + name);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
});
await mkdir("firmware", { recursive: true });
for (const { name, data } of files) await writeFile(`firmware/${name}`, data);
console.log(`${FIRMWARE.part} ${FIRMWARE.revision}: ${files.length} files downloaded and verified`);
