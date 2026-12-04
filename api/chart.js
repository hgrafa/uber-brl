// Yahoo's chart endpoint (query1.finance.yahoo.com/v8/finance/chart)
// is unofficial and may break or change without notice.

const ALLOWED = new Set(["UBER", "BRL=X"]);
const RANGES = new Set(["1d", "5d", "1mo", "6mo", "1y"]);
const INTERVALS = new Set(["5m", "15m", "1h", "1d"]);
const CACHE = "public, s-maxage=60, stale-while-revalidate=30";

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": CACHE,
    },
  });
}

export async function GET(request) {
  const url = new URL(request.url);
  const symbol = url.searchParams.get("symbol");
  const range = url.searchParams.get("range");
  const interval = url.searchParams.get("interval");
  if (!ALLOWED.has(symbol)) return json({ error: "symbol not allowed" }, 403);
  if (!RANGES.has(range) || !INTERVALS.has(interval)) return json({ error: "range" }, 400);

  const target = new URL(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}`,
  );
  target.searchParams.set("range", range);
  target.searchParams.set("interval", interval);

  try {
    const upstream = await fetch(target, {
      headers: { accept: "application/json", "user-agent": "uber-brl" },
      signal: AbortSignal.timeout(15_000),
    });
    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        "content-type": upstream.headers.get("content-type") || "application/json",
        "cache-control": CACHE,
      },
    });
  } catch {
    return json({ error: "upstream" }, 502);
  }
}
