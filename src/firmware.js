// The approved firmware. Change it here only, together with KZ-00022 in the part registry.
export const FIRMWARE = {
  part: "KZ-00022",
  revision: "A",
  name: "ZX-Wespi video firmware",
  author: "ZX Team",
  upstreamVersion: "v0.6.3",
  license: "GNU General Public License v3.0",
  release: "https://github.com/KILOZED/zx-iot-video/releases/tag/kz-00022-a",
  download: "https://github.com/KILOZED/zx-iot-video/releases/download/kz-00022-a/",
  files: [
    { name: "bootloader.bin", address: 0x1000, sha256: "56f8ca9e3df778484932345568bbdb0f26a39cfd1c26f1e5cc68d67729b7e855" },
    { name: "partition-table.bin", address: 0x8000, sha256: "156e801cae7e43875a539955e982bb007fb9019c20ec0c1a5362df0f7869eaa0" },
    { name: "ota_data_initial.bin", address: 0xd000, sha256: "7d2c7ac4888bfd75cd5f56e8d61f69595121183afc81556c876732fd3782c62f" },
    { name: "zx_iot_video.bin", address: 0x10000, sha256: "042bb31ad55d631c7d0b17a45c9b383d39e7c5f379d8758c70e427ea02222d17" },
  ],
};

export async function sha256(data) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

// Loads every file and checks it before any board is touched.
export async function loadFirmware(read, firmware = FIRMWARE) {
  return Promise.all(firmware.files.map(async ({ name, address, sha256: expected }) => {
    const data = await read(name);
    if (await sha256(data) !== expected) throw new Error(`The firmware file ${name} is damaged or is not the approved version.`);
    return { name, address, data };
  }));
}

// In the browser: the build puts the files next to each page.
export const fetchFirmware = () => loadFirmware(async (name) => {
  const res = await fetch(`firmware/${name}`, { cache: "no-cache" });
  if (!res.ok) throw new Error(`The firmware file ${name} could not be loaded.`);
  return new Uint8Array(await res.arrayBuffer());
});
