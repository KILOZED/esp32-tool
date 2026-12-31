// Serves dist/ to this computer only. Browsers allow Web Serial on localhost without HTTPS.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".txt": "text/plain; charset=utf-8" };
const port = Number(process.env.PORT || 8032);
createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://localhost").pathname));
  try {
    const file = path === "/" ? "/operator.html" : path;
    const body = await readFile(join("dist", file));
    res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream", "Cache-Control": "no-store" }).end(body);
  } catch { res.writeHead(404).end("Not found"); }
}).listen(port, "127.0.0.1", () => console.log(`Open http://localhost:${port} in Chrome or Edge. Press Ctrl+C to stop.`));
