// Yahoo's chart endpoint (query1.finance.yahoo.com/v8/finance/chart)
// is unofficial and may break or change without notice.

const ALLOWED = new Set(["UBER", "BRL=X"]);
const RANGES = new Set(["1d", "5d", "1mo", "6mo", "1y"]);
const INTERVALS = new Set(["5m", "15m", "1h", "1d"]);

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "cache-control": "max-age=60",
};

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "content-type": "application/json; charset=utf-8" },
  });
}

export default {
  async fetch(request) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS });
    }
    if (request.method !== "GET") return json({ error: "method" }, 405);

    const url = new URL(request.url);
    const match = url.pathname.match(/^\/v8\/finance\/chart\/([^/]+)$/);
    if (!match) return json({ error: "not found" }, 404);

    let symbol;
    try {
      symbol = decodeURIComponent(match[1]);
    } catch {
      return json({ error: "symbol" }, 400);
    }
    if (!ALLOWED.has(symbol)) return json({ error: "symbol not allowed" }, 403);

    const range = url.searchParams.get("range");
    const interval = url.searchParams.get("interval");
    if (!RANGES.has(range) || !INTERVALS.has(interval)) {
      return json({ error: "range" }, 400);
    }

    const target = new URL(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}`,
    );
    target.searchParams.set("range", range);
    target.searchParams.set("interval", interval);

    let upstream;
    try {
      upstream = await globalThis.fetch(target, {
        headers: {
          accept: "application/json",
          "user-agent": "uber-brl-proxy",
        },
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      return json({ error: "upstream" }, 502);
    }

    const headers = new Headers(CORS);
    headers.set("content-type", upstream.headers.get("content-type") || "application/json");
    return new Response(upstream.body, { status: upstream.status, headers });
  },
};
