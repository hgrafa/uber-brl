import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

const root = fileURLToPath(new URL(".", import.meta.url));
const src = readFileSync(new URL("./app.js", import.meta.url), "utf8");
const sandbox = {};
runInNewContext(src, sandbox, { filename: "app.js" });
const { parseSeries, align, pctChange } = sandbox.__test;

const parsed = parseSeries({
  chart: {
    result: [{
      timestamp: [30, 10, 20],
      indicators: { quote: [{ close: [3, null, 2] }] },
    }],
  },
});
const same = (actual, expected) => assert.equal(JSON.stringify(actual), JSON.stringify(expected));
same(parsed, [
  { t: 20, v: 2 },
  { t: 30, v: 3 },
]);
same(parseSeries({}), []);
same(parseSeries({ chart: { result: null, error: { description: "x" } } }), []);

const fx = [
  { t: 10, v: 5 },
  { t: 10, v: 5.5 },
  { t: 30, v: 9 },
];
const rows = align(
  [
    { t: 0, v: 8 },
    { t: 40, v: 8 },
    { t: 20, v: 8 },
    { t: 30, v: 8 },
  ],
  fx,
);
same(
  rows.map((r) => [r.t, r.fx, r.brl]),
  [
    [20, 5.5, 44],
    [30, 9, 72],
    [40, 9, 72],
  ],
);
assert.equal(rows[0].fx, 5.5);
assert.notEqual(rows[0].fx, (5.5 + 9) / 2);
same(align([], fx), []);
same(align([{ t: 20, v: 1 }], []), []);

const pct = pctChange(
  [
    { t: 1, v: 10 },
    { t: 2, v: 8 },
  ],
  (p) => p.v,
);
assert.equal(pct[0].v, 0);
assert.ok(Math.abs(pct[1].v + 0.2) < 1e-12);
same(pctChange([], (p) => p.v), []);

const workerUrl = new URL("./worker/index.js", import.meta.url).href;
const script = `
import worker from ${JSON.stringify(workerUrl)};
import assert from "node:assert/strict";

const calls = [];
globalThis.fetch = async (url) => {
  calls.push(String(url));
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
};

const denied = await worker.fetch(new Request("https://proxy.test/v8/finance/chart/AAPL?range=1d&interval=5m"));
assert.equal(denied.status, 403);
assert.equal(denied.headers.get("access-control-allow-origin"), "*");
assert.equal(denied.headers.get("cache-control"), "max-age=60");
assert.equal(calls.length, 0);

const badRange = await worker.fetch(new Request("https://proxy.test/v8/finance/chart/UBER?range=max&interval=1d"));
assert.equal(badRange.status, 400);

const missing = await worker.fetch(new Request("https://proxy.test/other"));
assert.equal(missing.status, 404);

const opt = await worker.fetch(new Request("https://proxy.test/v8/finance/chart/UBER", { method: "OPTIONS" }));
assert.equal(opt.status, 204);
assert.equal(opt.headers.get("access-control-allow-origin"), "*");

const ok = await worker.fetch(new Request("https://proxy.test/v8/finance/chart/BRL%3DX?range=1d&interval=5m"));
assert.equal(ok.status, 200);
assert.equal(ok.headers.get("access-control-allow-origin"), "*");
assert.equal(ok.headers.get("cache-control"), "max-age=60");
assert.deepEqual(calls, [
  "https://query1.finance.yahoo.com/v8/finance/chart/BRL%3DX?range=1d&interval=5m",
]);
assert.equal((await ok.json()).ok, true);
`;

const run = spawnSync(
  process.execPath,
  ["--experimental-detect-module", "--input-type=module", "-e", script],
  { encoding: "utf8", cwd: root },
);
if (run.status !== 0) {
  process.stderr.write(run.stdout || "");
  process.stderr.write(run.stderr || "");
  process.exit(run.status || 1);
}

console.log("align, percent and worker checks ok");
