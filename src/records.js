// Test results, kept in this browser until they are saved to a file.
const KEY = "kilozed-esp32-results";
export const FIELDS = ["time", "result", "item", "mac", "chip", "flashSize", "flashId", "fuses", "pattern", "erase", "firmware", "firmwareRevision", "order", "tester", "reason", "seconds"];

export const all = (store = localStorage) => JSON.parse(store.getItem(KEY) || "[]");
export function add(record, store = localStorage) {
  store.setItem(KEY, JSON.stringify([...all(store), record]));
}
export const earlierPass = (mac, store = localStorage) => mac ? all(store).findLast((r) => r.mac === mac && r.result === "PASS") : undefined;

// Only a flashed board can have had its test in the reference carrier.
export const wasFlashed = (mac, store = localStorage) => Boolean(mac) && all(store).some((r) => r.mac === mac && r.item === "KZ-00025" && r.result === "PASS");

// What to say about a board that has passed before. Flashing a tested blank board is normal, and so is
// erasing one that was flashed for its carrier test.
export function earlierNote(seen, item) {
  if (!seen) return "";
  const day = new Date(seen.time).toLocaleDateString([], { month: "short", day: "numeric" });
  return seen.item !== item
    ? `Tested before on ${day}, as expected.`
    : `This board already passed on ${day}. That's fine if you meant to test it again. If not, put it in the hold box and ask.`;
}

export function toCsv(records) {
  // A leading apostrophe stops a spreadsheet from running typed text as a formula.
  const cell = (v) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return [FIELDS.join(","), ...records.map((r) => FIELDS.map((f) => cell(r[f])).join(","))].join("\r\n") + "\r\n";
}
