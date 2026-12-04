import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const src = readFileSync(new URL("./app.js", import.meta.url), "utf8");
const sandbox = {};
runInNewContext(src, sandbox, { filename: "app.js" });
const { align, pctChange } = sandbox.__test;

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
assert.equal(JSON.stringify(rows.map((r) => [r.t, r.fx, r.brl])), JSON.stringify([
  [20, 5.5, 44],
  [30, 9, 72],
  [40, 9, 72],
]));
assert.notEqual(rows[0].fx, (5.5 + 9) / 2);

const pct = pctChange([{ t: 1, v: 10 }, { t: 2, v: 8 }], (p) => p.v);
assert.equal(pct[0].v, 0);
assert.ok(Math.abs(pct[1].v + 0.2) < 1e-12);

console.log("align and pct ok");
