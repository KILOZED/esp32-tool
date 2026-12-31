// Test results, kept in this browser until they are saved to a file.
const KEY = "kilozed-esp32-results";
export const FIELDS = ["time", "result", "item", "mac", "chip", "flashSize", "flashId", "fuses", "pattern", "erase", "firmware", "firmwareRevision", "order", "tester", "reason", "seconds"];

export const all = (store = localStorage) => JSON.parse(store.getItem(KEY) || "[]");
export function add(record, store = localStorage) {
  store.setItem(KEY, JSON.stringify([...all(store), record]));
}
export const earlierPass = (mac, store = localStorage) => mac ? all(store).findLast((r) => r.mac === mac && r.result === "PASS") : undefined;

export function toCsv(records) {
  // A leading apostrophe stops a spreadsheet from running typed text as a formula.
  const cell = (v) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return [FIELDS.join(","), ...records.map((r) => FIELDS.map((f) => cell(r[f])).join(","))].join("\r\n") + "\r\n";
}
