// Builds the static pages into dist/.
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { build } from "esbuild";
import { loadFirmware } from "../src/firmware.js";

const files = await loadFirmware((name) => readFile(`firmware/${name}`)).catch((e) => {
  console.error(`${e.message}\nRun: npm run firmware`);
  process.exit(1);
});
await rm("dist", { recursive: true, force: true });
await mkdir("dist/firmware", { recursive: true });
await cp("public", "dist", { recursive: true });
for (const { name, data } of files) await writeFile(`dist/firmware/${name}`, data);
await build({ entryPoints: ["src/operator.js"], bundle: true, format: "esm", target: "es2022", minify: true, legalComments: "none", outdir: "dist" });

const licenses = [];
for (const [pkg, file] of [["@espressif/esptool-js", "LICENSE"], ["esp-flasher-stub", "LICENSE-APACHE"], ["pako", "LICENSE"], ["atob-lite", "LICENSE.md"]]) {
  const { version } = JSON.parse(await readFile(`node_modules/${pkg}/package.json`));
  licenses.push(`${pkg} ${version}\n\n${await readFile(`node_modules/${pkg}/${file}`, "utf8")}`);
}
await writeFile("dist/licenses.txt", licenses.join(`\n${"=".repeat(80)}\n\n`));
console.log("Built dist/");
