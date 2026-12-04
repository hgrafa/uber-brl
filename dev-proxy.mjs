// Yahoo's chart endpoint is unofficial and may break.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const port = Number(process.env.PORT) || 8787;
const yahoo = "https://query1.finance.yahoo.com";

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".toml": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

function localFile(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  const rel = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  if (rel.split("/").some((part) => part.startsWith("."))) return null;
  const full = resolve(root, rel);
  const base = root.endsWith(sep) ? root : root + sep;
  if (full !== root && !full.startsWith(base)) return null;
  return full;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${port}`);

  if (url.pathname.startsWith("/v8/finance/chart/")) {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { "content-type": "text/plain; charset=utf-8" });
      res.end("method");
      return;
    }
    try {
      const upstream = await fetch(yahoo + req.url, {
        method: "GET",
        headers: { accept: "application/json", "user-agent": "uber-brl-proxy" },
        signal: AbortSignal.timeout(15_000),
      });
      const body = Buffer.from(await upstream.arrayBuffer());
      res.writeHead(upstream.status, {
        "content-type": upstream.headers.get("content-type") || "application/json",
        "cache-control": "max-age=60",
      });
      if (req.method === "HEAD") res.end();
      else res.end(body);
    } catch (err) {
      console.error(err instanceof Error ? err.message : err);
      res.writeHead(502, { "content-type": "text/plain; charset=utf-8" });
      res.end("upstream");
    }
    return;
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { "content-type": "text/plain; charset=utf-8" });
    res.end("method");
    return;
  }

  const file = localFile(url.pathname);
  if (!file) {
    res.writeHead(403, { "content-type": "text/plain; charset=utf-8" });
    res.end("forbidden");
    return;
  }

  try {
    const data = await readFile(file);
    const type = types[extname(file)] || "application/octet-stream";
    res.writeHead(200, { "content-type": type, "cache-control": "no-cache" });
    if (req.method === "HEAD") res.end();
    else res.end(data);
  } catch {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("not found");
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`http://127.0.0.1:${port}`);
});
