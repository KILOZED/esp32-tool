// Serves dist/ to this computer only. Browsers allow Web Serial on localhost without HTTPS.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".txt": "text/plain; charset=utf-8" };
const port = Number(process.env.PORT || 8032);
createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://localhost").pathname));
  try {
    if (["/", "/operator", "/flash"].includes(path)) return res.writeHead(302, { Location: path === "/" ? "/operator/" : `${path}/` }).end();
    const file = path.endsWith("/") ? `${path}index.html` : path;
    const body = await readFile(join("dist", file));
    res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream", "Cache-Control": "no-store" }).end(body);
  } catch { res.writeHead(404).end("Not found"); }
}).listen(port, "127.0.0.1", () => console.log(`In Chrome or Edge, open:\n  http://localhost:${port}/operator/  the operator page\n  http://localhost:${port}/flash/     the customer page\nPress Ctrl+C to stop.`));
