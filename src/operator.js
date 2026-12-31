import { choosePort, openBoard } from "./board.js";
import { FIRMWARE, loadFirmware } from "./firmware.js";
import { inspect, STEPS } from "./inspect.js";
import * as records from "./records.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const flashing = () => $("flashed").checked;
let busy = false;
let retries = 0;
let log = [];

for (const id of ["tester", "order"]) {
  $(id).value = localStorage.getItem(`kilozed-${id}`) || "";
  $(id).addEventListener("input", () => { localStorage.setItem(`kilozed-${id}`, $(id).value.trim()); refresh(); });
}
for (const id of ["blank", "flashed"]) $(id).addEventListener("change", () => { retries = 0; verdict(); showSteps(); refresh(); });
$("start").addEventListener("click", run);
$("save").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([records.toCsv(records.all())], { type: "text/csv" }));
  el("a", { href: url, download: `esp32-results-${new Date().toISOString().slice(0, 10)}.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
addEventListener("beforeunload", (e) => { if (busy) e.preventDefault(); });

function refresh() {
  const ready = $("tester").value.trim() && $("order").value.trim();
  $("start").disabled = busy || !ready || !navigator.serial;
  $("start").textContent = busy ? "Testing…" : flashing() ? "Test and flash this board" : "Test this board";
  for (const id of ["blank", "flashed", "tester", "order"]) $(id).disabled = busy;
  $("hint").textContent = !navigator.serial ? "This browser can't reach the board. Open this page in Google Chrome or Microsoft Edge."
    : !ready ? "First fill in your name and the order number."
    : busy ? "Don't unplug the board." : "Everything on the board will be erased.";
  const list = records.all();
  $("count").textContent = `${list.filter((r) => r.result === "PASS").length} passed, ${list.filter((r) => r.result === "FAIL").length} failed`;
  $("rows").replaceChildren(...list.slice(-15).reverse().map((r) => el("tr", {},
    el("td", { textContent: new Date(r.time).toLocaleString([], { dateStyle: "short", timeStyle: "short" }) }),
    el("td", { textContent: r.result, className: r.result.toLowerCase() }),
    el("td", { textContent: r.item }), el("td", { textContent: r.mac }), el("td", { textContent: r.reason }))));
  $("save").disabled = !list.length;
}

function showSteps(current, failed) {
  const keys = Object.keys(STEPS).filter((k) => k !== "firmware" || flashing());
  const at = current === null ? keys.length : keys.indexOf(current);
  $("steps").replaceChildren(...keys.map((k, i) => {
    const state = current === undefined || i > at ? "todo" : i < at ? "done" : failed ? "stopped" : "now";
    return el("li", { className: state },
      el("span", { textContent: STEPS[k] }), el("b", { id: state === "now" ? "percent" : "", textContent: { done: "OK", stopped: "Stopped" }[state] || "" }));
  }));
}

function verdict(kind = "", title = "", ...lines) {
  $("verdict").className = kind;
  $("verdict").replaceChildren(...(kind ? [el("h2", { textContent: title }), ...lines.filter(Boolean).map((t) => el("p", { textContent: t }))] : []));
}

async function run() {
  let port;
  try { port = await choosePort(); }
  catch { return verdict("retry", "No board chosen", "Plug in the board, click the button again, and pick the CP2102 entry in the list.", "If the list is empty, try another USB cable. Some cables only carry power."); }

  busy = true; log = []; verdict(); showSteps("identify"); refresh();
  const started = Date.now();
  const flash = flashing();
  let board, step = "identify", r;
  try {
    // Check the firmware before touching the board.
    const firmware = flash ? await loadFirmware(async (name) => {
      const res = await fetch(`firmware/${name}`, { cache: "no-cache" });
      if (!res.ok) throw new Error(`The firmware file ${name} could not be loaded.`);
      return new Uint8Array(await res.arrayBuffer());
    }) : null;
    board = await openBoard(port, (line) => log.push(line));
    r = await inspect(board, {
      firmware,
      onStep: (s) => { step = s; showSteps(s); },
      onProgress: (p) => { if ($("percent")) $("percent").textContent = `${Math.round(p * 100)}%`; },
    });
    if (r.result === "PASS" && flash) await board.restart().catch(() => {});
  } catch (e) {
    r = { result: "RETRY", reason: e.message || String(e) };
  } finally {
    await board?.close().catch(() => {});
    busy = false;
  }
  if (r.result !== "PASS") showSteps(step, true);

  const seen = records.earlierPass(r.mac);
  const record = {
    ...r, time: new Date(started).toISOString(), item: flash ? "KZ-00025" : "KZ-00024",
    firmwareRevision: r.firmware === "PASS" ? `${FIRMWARE.part} ${FIRMWARE.revision}` : "",
    order: $("order").value.trim(), tester: $("tester").value.trim(), seconds: Math.round((Date.now() - started) / 1000),
  };
  let saved = true;
  try { records.add(record); } catch { saved = false; }
  const unsaved = !saved && "The result could not be recorded. Write it down, and ask for help before you go on.";
  const again = seen && `This board already passed on ${new Date(seen.time).toLocaleString()}. If you didn't test it before, put it in the hold box and ask.`;

  if (r.result === "PASS") {
    retries = 0;
    verdict("pass", "PASS", flash ? "Next, test it in the reference carrier. Don't label it yet." : "Put it in the KZ-00024 bin. It gets no label.", again, unsaved);
  } else if (r.result === "FAIL") {
    retries = 0;
    verdict("fail", "FAIL", "Put it in the reject box.", r.reason, unsaved);
  } else if (++retries < 3) {
    verdict("retry", "TRY AGAIN", "This may be the cable, not the board. Unplug it, try another cable, and test it again.",
      "If it can't connect, hold the BOOT button on the board while you click the button.", unsaved);
  } else {
    retries = 0;
    verdict("fail", "HOLD", "It did not work three times. Put it in the hold box and ask.", r.reason, unsaved);
  }
  $("log").textContent = [...log, r.reason && `Result: ${r.result}. ${r.reason}`].filter(Boolean).join("\n");
  refresh();
}

$("fw").textContent = `${FIRMWARE.part} ${FIRMWARE.revision}`;
$("credit").replaceChildren(`${FIRMWARE.name} ${FIRMWARE.upstreamVersion} by the ${FIRMWARE.author}, ${FIRMWARE.license}. `,
  el("a", { href: FIRMWARE.release, textContent: "Source and license", target: "_blank", rel: "noopener" }));
showSteps(); refresh();
