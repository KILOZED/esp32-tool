import { choosePort, COMMON_USB_CHIPS, openBoard } from "./board.js";
import { FIRMWARE, fetchFirmware } from "./firmware.js";
import { flash } from "./flash.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
let busy = false;

addEventListener("beforeunload", (e) => { if (busy) e.preventDefault(); });

function show(kind, title, ...lines) {
  $("result").className = kind ? `result result--${kind}` : "";
  $("result").replaceChildren(...(kind ? [el("h2", { textContent: title }), ...lines.map((l) => typeof l === "string" ? el("p", { textContent: l }) : l)] : []));
}

function progress(text, part) {
  $("progress").hidden = !text;
  $("step").textContent = text || "";
  if (part === undefined) $("bar").removeAttribute("value"); else $("bar").value = part;
}

const allPorts = () => el("p", {}, el("button", { type: "button", className: "link", textContent: "Show every device instead", onclick: () => run(null) }));

async function run(filters) {
  if (busy) return;
  let port;
  try { port = await choosePort({ filters, reuse: false }); }
  catch {
    return show("retry", "No ESP32 chosen", "Click the button again and pick your ESP32 from the list. The one in the kit is called CP2102.",
      "Nothing in the list? Try another USB cable first, because many only carry power. Then see “If it doesn't work” below.", allPorts());
  }
  busy = true; $("start").disabled = true; show(); progress("Connecting");
  const log = [];
  let board, r;
  try {
    const firmware = await fetchFirmware();
    board = await openBoard(port, (line) => log.push(line));
    let step;
    r = await flash(board, firmware, { onStep: (s) => { step = s; progress(s); }, onProgress: (p) => progress(step, p) });
    if (r.result === "DONE") await board.restart().catch(() => {});
  } catch (e) {
    r = { result: "RETRY", reason: e.message || String(e) };
  } finally {
    await board?.close().catch(() => {});
    busy = false; $("start").disabled = false; progress();
  }
  if (r.result === "DONE") {
    $("start").textContent = "Flash another ESP32";
    show("done", "Your ESP32 is ready", "The firmware is on it and was checked. Unplug the USB cable, then go on with the last step of your assembly guide.");
  } else if (r.result === "WRONG") {
    show("wrong", "This ESP32 can't be used", r.reason, "Did it come with your KILOZED kit? Write to us, and include the technical details from below.");
  } else {
    show("retry", "That didn't work yet", "Your ESP32 isn't damaged, and you can simply try again.",
      "Unplug it and plug it back in, or try another USB cable. If it still can't connect, hold the BOOT button on the ESP32 while you click the button.");
  }
  $("log").textContent = [...log, r.reason && `Result: ${r.result}. ${r.reason}`].filter(Boolean).join("\n");
  $("result").scrollIntoView({ block: "nearest" });
}

$("start").addEventListener("click", () => run(COMMON_USB_CHIPS));
$("fw").textContent = `${FIRMWARE.name} ${FIRMWARE.upstreamVersion}, KILOZED part ${FIRMWARE.part} revision ${FIRMWARE.revision}. Made by the ${FIRMWARE.author} and licensed under the ${FIRMWARE.license}.`;
$("source").href = FIRMWARE.release;
if (!navigator.serial) {
  $("start").disabled = true;
  show("retry", "Please use Chrome or Edge", "This browser can't reach your ESP32. Open this page in Google Chrome or Microsoft Edge, on a computer rather than a phone or tablet.");
}
