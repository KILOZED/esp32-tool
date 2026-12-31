// Builds the static pages into dist/operator/ and dist/flash/.
import { createHash } from "node:crypto";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { build } from "esbuild";
import { loadFirmware } from "../src/firmware.js";

const files = await loadFirmware((name) => readFile(`firmware/${name}`)).catch((e) => {
  console.error(`${e.message}\nRun: npm run firmware`);
  process.exit(1);
});
await rm("dist", { recursive: true, force: true });
// Each page is a complete folder of its own, because they are deployed to different sites.
const PAGES = { operator: "src/operator.js", flash: "src/customer.js" };
for (const [page, script] of Object.entries(PAGES)) {
  await mkdir(`dist/${page}/firmware`, { recursive: true });
  await cp(`public/${page}`, `dist/${page}`, { recursive: true });
  for (const { name, data } of files) await writeFile(`dist/${page}/firmware/${name}`, data);
  await build({ entryPoints: [script], bundle: true, format: "esm", target: "es2022", minify: true, legalComments: "none", outfile: `dist/${page}/page.js` });
  // A version in the address, so that browsers do not combine a new page with an old script or style.
  let html = await readFile(`dist/${page}/index.html`, "utf8");
  for (const name of ["page.js", "style.css"]) {
    const version = createHash("sha256").update(await readFile(`dist/${page}/${name}`)).digest("hex").slice(0, 8);
    html = html.replace(`"${name}"`, `"${name}?v=${version}"`);
  }
  await writeFile(`dist/${page}/index.html`, html);
}

const licenses = [];
for (const [pkg, file] of [["@espressif/esptool-js", "LICENSE"], ["esp-flasher-stub", "LICENSE-APACHE"], ["pako", "LICENSE"], ["atob-lite", "LICENSE.md"]]) {
  const { version } = JSON.parse(await readFile(`node_modules/${pkg}/package.json`));
  licenses.push(`${pkg} ${version}\n\n${await readFile(`node_modules/${pkg}/${file}`, "utf8")}`);
}
for (const page of Object.keys(PAGES)) await writeFile(`dist/${page}/licenses.txt`, licenses.join(`\n${"=".repeat(80)}\n\n`));
console.log("Built dist/operator/ and dist/flash/");
