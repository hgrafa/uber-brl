"use strict";

const REFRESH_MS = 60_000;
const SHARES_KEY = "uber-brl-shares";
const TZ = "America/Sao_Paulo";

const PERIODS = {
  "1d": { range: "1d", interval: "5m" },
  "5d": { range: "5d", interval: "15m" },
  "1mo": { range: "1mo", interval: "1h" },
  "6mo": { range: "6mo", interval: "1d" },
  "1y": { range: "1y", interval: "1d" },
};

const BAR = {
  "5m": "Barras de 5 min.",
  "15m": "Barras de 15 min.",
  "1h": "Barras de 1 hora.",
  "1d": "Barras de 1 dia.",
};

const brlFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const usdFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "USD" });
const brlSign = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", signDisplay: "exceptZero" });
const usdSign = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "USD", signDisplay: "exceptZero" });
const fxFmt = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const pctFmt = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: "exceptZero",
});
const pctAxis = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});

const COLOR = {
  brl: "#e2b340",
  usdLine: "rgba(186, 198, 214, 0.55)",
  fxLine: "rgba(126, 184, 156, 0.5)",
  usd: "#bac6d6",
  fx: "#7eb89c",
};

function parseSeries(payload) {
  const result = payload && payload.chart && payload.chart.result && payload.chart.result[0];
  const closes = result && result.indicators && result.indicators.quote && result.indicators.quote[0] && result.indicators.quote[0].close;
  if (!result || !result.timestamp || !closes) return [];
  const points = [];
  for (let i = 0; i < result.timestamp.length; i++) {
    const v = closes[i];
    if (typeof v !== "number" || !Number.isFinite(v)) continue;
    points.push({ t: result.timestamp[i], v });
  }
  points.sort((a, b) => a.t - b.t);
  return points;
}

// Latest FX at or before the print. A later quote must not leak in, and two quotes are never blended.
function align(stock, fx) {
  const quotes = fx.slice().sort((a, b) => a.t - b.t);
  const prints = stock.slice().sort((a, b) => a.t - b.t);
  const rows = [];
  let j = 0;
  for (const print of prints) {
    while (j + 1 < quotes.length && quotes[j + 1].t <= print.t) j++;
    const quote = quotes[j];
    if (!quote || quote.t > print.t) continue;
    rows.push({ t: print.t, usd: print.v, fx: quote.v, brl: print.v * quote.v });
  }
  return rows;
}

function pctChange(points, pick) {
  if (!points.length) return [];
  const v0 = pick(points[0]);
  if (!Number.isFinite(v0) || v0 === 0) return [];
  return points.map((p) => ({ t: p.t, v: pick(p) / v0 - 1 }));
}

function parseShares(raw) {
  const text = String(raw || "").trim().replace(/\s/g, "");
  if (!text) return null;
  const normalized = text.includes(",") && !text.includes(".") ? text.replace(",", ".") : text.replace(/,/g, "");
  const n = Number(normalized);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

function endpoint(symbol, spec) {
  const q = new URLSearchParams({ symbol, range: spec.range, interval: spec.interval });
  return `/api/chart?${q}`;
}

function netMessage() {
  return "Não foi possível buscar as cotações.";
}

async function load(spec) {
  let stockRes;
  let fxRes;
  try {
    [stockRes, fxRes] = await Promise.all([
      fetch(endpoint("UBER", spec), { cache: "no-store" }),
      fetch(endpoint("BRL=X", spec), { cache: "no-store" }),
    ]);
  } catch {
    throw new Error(netMessage());
  }
  if (!stockRes.ok || !fxRes.ok) throw new Error(netMessage());

  let stockJson;
  let fxJson;
  try {
    [stockJson, fxJson] = await Promise.all([stockRes.json(), fxRes.json()]);
  } catch {
    throw new Error("A resposta da cotação não veio em JSON.");
  }

  const stock = parseSeries(stockJson);
  const fx = parseSeries(fxJson);
  if (!stock.length || !fx.length) throw new Error("A cotação veio sem pontos neste período.");
  const rows = align(stock, fx);
  if (!rows.length) throw new Error("Não houve câmbio em nenhum horário da UBER neste período.");
  return { spec, stock, fx, rows };
}

function fmtAbs(kind, value) {
  if (kind === "fx") return fxFmt.format(value);
  return (kind === "usd" ? usdSign : brlSign).format(value);
}

function movement(kind, first, last) {
  if (!Number.isFinite(first) || !Number.isFinite(last) || first === 0) {
    return { cls: "flat", text: "—" };
  }
  const pct = last / first - 1;
  const cls = pct > 0 ? "up" : pct < 0 ? "down" : "flat";
  return { cls, text: `${pctFmt.format(pct)} · ${fmtAbs(kind, last - first)}` };
}

function fmtValue(kind, value) {
  if (kind === "fx") return fxFmt.format(value);
  if (kind === "usd") return usdFmt.format(value);
  if (kind === "pct") return pctFmt.format(value);
  return brlFmt.format(value);
}

function fmtWhen(sec, interval) {
  const date = new Date(sec * 1000);
  if (interval === "1d") {
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone: "UTC",
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(date);
  }
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TZ,
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function fmtTick(sec, interval) {
  const date = new Date(sec * 1000);
  if (interval === "1d") {
    return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", day: "2-digit", month: "2-digit" }).format(date);
  }
  if (interval === "5m") {
    return new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(date);
  }
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TZ,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function extrema(series) {
  let minI = 0;
  let maxI = 0;
  for (let i = 1; i < series.length; i++) {
    if (series[i].v < series[minI].v) minI = i;
    if (series[i].v > series[maxI].v) maxI = i;
  }
  return series.map((_, i) => (i === minI || i === maxI ? 4 : 0));
}

function xy(points) {
  return points.map((p) => ({ x: p.t, y: p.v }));
}

function clock() {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date());
}

if (typeof document === "undefined") {
  globalThis.__test = { parseSeries, align, pctChange };
}

function init() {
  const app = document.querySelector("#app");
  const status = document.querySelector("#status");
  let current = document.querySelector('.periods button[aria-pressed="true"]')?.dataset.range || "1d";
  let seq = 0;
  let timer = 0;
  let last = null;
  let painted = null;
  let priceChart = null;
  let pctChart = null;

  if (typeof Chart !== "undefined") {
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    Chart.defaults.color = "#c9d4cc";
  }

  function setStatus(text) {
    status.textContent = text;
  }

  function setCard(name, value, move) {
    const card = document.querySelector(`[data-card="${name}"]`);
    card.querySelector("[data-value]").textContent = value;
    const delta = card.querySelector("[data-delta]");
    delta.textContent = move.text;
    delta.className = `delta ${move.cls}`;
  }

  function clearView() {
    last = null;
    painted = null;
    for (const name of ["brl", "usd", "fx"]) {
      setCard(name, "—", { cls: "flat", text: "no período" });
    }
    const hint = document.querySelector('[data-card="brl"] [data-hint]');
    if (hint) hint.textContent = "";
    priceChart?.destroy();
    pctChart?.destroy();
    priceChart = null;
    pctChart = null;
    document.querySelector("#position").hidden = true;
  }

  function axisTitle(text, color) {
    return { display: true, text, color, font: { size: 11, weight: "500" } };
  }

  function draw(prev, canvas, config) {
    prev?.destroy();
    if (typeof Chart === "undefined") return null;
    return new Chart(canvas, config);
  }

  function paint(model) {
    const { spec, stock, fx, rows } = model;
    const brl0 = rows[0].brl;
    const brl1 = rows[rows.length - 1].brl;
    const usd0 = stock[0].v;
    const usd1 = stock[stock.length - 1].v;
    const fx0 = fx[0].v;
    const fx1 = fx[fx.length - 1].v;

    setCard("brl", fmtValue("brl", brl1), movement("brl", brl0, brl1));
    setCard("usd", fmtValue("usd", usd1), movement("usd", usd0, usd1));
    setCard("fx", fmtValue("fx", fx1), movement("fx", fx0, fx1));
    document.querySelector('[data-card="brl"] [data-hint]').textContent =
      `Dólar usado neste preço: ${fxFmt.format(rows[rows.length - 1].fx)}`;
    document.querySelector("#bar-size").textContent = BAR[spec.interval] || "";
    updatePosition(model);

    document.querySelector("#chart-price").setAttribute(
      "aria-label",
      `UBER em reais a ${fmtValue("brl", brl1)}, variação ${pctFmt.format(brl1 / brl0 - 1)} no período.`,
    );

    const priceConfig = {
      type: "line",
      data: {
        datasets: [
          {
            label: "USD/BRL",
            data: xy(fx),
            borderColor: COLOR.fxLine,
            backgroundColor: COLOR.fx,
            borderWidth: 1,
            pointRadius: 0,
            pointHoverRadius: 3,
            tension: 0,
            yAxisID: "yFx",
            fmt: "fx",
          },
          {
            label: "UBER (US$)",
            data: xy(stock),
            borderColor: COLOR.usdLine,
            backgroundColor: COLOR.usd,
            borderWidth: 1,
            pointRadius: 0,
            pointHoverRadius: 3,
            tension: 0,
            yAxisID: "yUsd",
            fmt: "usd",
          },
          {
            label: "UBER (R$)",
            data: rows.map((r) => ({ x: r.t, y: r.brl })),
            borderColor: COLOR.brl,
            backgroundColor: COLOR.brl,
            borderWidth: 2.5,
            pointRadius: 0,
            pointHoverRadius: 4,
            tension: 0,
            yAxisID: "y",
            fmt: "brl",
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: "nearest", axis: "x", intersect: false },
        plugins: {
          legend: { reverse: true, labels: { boxWidth: 16, boxHeight: 2, color: "#d5ddd6", padding: 14 } },
          tooltip: tooltipFor(spec.interval),
        },
        scales: {
          x: xScale(spec.interval),
          y: {
            position: "left",
            grace: "6%",
            title: axisTitle("R$", "rgba(226, 179, 64, 0.9)"),
            ticks: {
              color: "rgba(226, 179, 64, 0.9)",
              maxTicksLimit: 6,
              callback: (v) => Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 0 }),
            },
            grid: { color: "rgba(232, 220, 188, 0.06)" },
            border: { color: "rgba(226, 179, 64, 0.35)" },
          },
          yUsd: {
            position: "right",
            weight: 1,
            grace: "8%",
            title: axisTitle("US$", "rgba(186, 198, 214, 0.75)"),
            ticks: {
              color: "rgba(186, 198, 214, 0.7)",
              maxTicksLimit: 5,
              font: { size: 11 },
              callback: (v) => Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 1 }),
            },
            grid: { drawOnChartArea: false },
            border: { color: "rgba(186, 198, 214, 0.28)" },
          },
          yFx: {
            position: "right",
            weight: 2,
            grace: "8%",
            title: axisTitle("USD/BRL", "rgba(126, 184, 156, 0.75)"),
            ticks: {
              color: "rgba(126, 184, 156, 0.7)",
              maxTicksLimit: 5,
              font: { size: 11 },
              callback: (v) => Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            },
            grid: { drawOnChartArea: false },
            border: { color: "rgba(126, 184, 156, 0.28)" },
          },
        },
      },
    };

    const brlPct = pctChange(rows, (r) => r.brl);
    const usdPct = pctChange(stock, (p) => p.v);
    const fxPct = pctChange(fx, (p) => p.v);
    const bounds = pctBounds([brlPct, usdPct, fxPct]);

    document.querySelector("#chart-pct").setAttribute(
      "aria-label",
      `Variação no período: UBER em reais ${pctFmt.format(brlPct[brlPct.length - 1].v)}, UBER em dólar ${pctFmt.format(usdPct[usdPct.length - 1].v)}, câmbio ${pctFmt.format(fxPct[fxPct.length - 1].v)}.`,
    );

    const pctConfig = {
      type: "line",
      data: {
        datasets: [
          seriesPct("USD/BRL", fxPct, COLOR.fx, 1.5),
          seriesPct("UBER (US$)", usdPct, COLOR.usd, 1.5),
          seriesPct("UBER (R$)", brlPct, COLOR.brl, 2.25),
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: "nearest", axis: "x", intersect: false },
        plugins: {
          legend: { reverse: true, labels: { boxWidth: 16, boxHeight: 2, color: "#d5ddd6", padding: 14 } },
          tooltip: tooltipFor(spec.interval),
        },
        scales: {
          x: xScale(spec.interval),
          y: {
            min: bounds.min,
            max: bounds.max,
            ticks: {
              color: "#c9d4cc",
              maxTicksLimit: 6,
              callback: (v) => pctAxis.format(Number(v)),
            },
            grid: { color: "rgba(232, 220, 188, 0.06)" },
            border: { color: "rgba(232, 220, 188, 0.12)" },
          },
        },
      },
    };

    priceChart = draw(priceChart, document.querySelector("#chart-price"), priceConfig);
    pctChart = draw(pctChart, document.querySelector("#chart-pct"), pctConfig);
    if (!priceChart) setStatus("Números atualizados, mas a biblioteca de gráficos não carregou.");
  }

  function seriesPct(label, points, color, width) {
    return {
      label,
      data: xy(points),
      borderColor: color,
      backgroundColor: color,
      borderWidth: width,
      pointRadius: extrema(points),
      pointHoverRadius: 4,
      pointBorderWidth: 0,
      tension: 0,
      fmt: "pct",
    };
  }

  function pctBounds(list) {
    let min = 0;
    let max = 0;
    for (const series of list) {
      for (const p of series) {
        if (p.v < min) min = p.v;
        if (p.v > max) max = p.v;
      }
    }
    const span = max - min || 0.01;
    return { min: min - span * 0.08, max: max + span * 0.08 };
  }

  function xScale(interval) {
    return {
      type: "linear",
      ticks: {
        maxTicksLimit: 6,
        color: "#9aa69e",
        maxRotation: 0,
        callback: (value) => fmtTick(Number(value), interval),
      },
      grid: { color: "rgba(232, 220, 188, 0.05)" },
      border: { color: "rgba(232, 220, 188, 0.12)" },
    };
  }

  function tooltipFor(interval) {
    return {
      backgroundColor: "#1c241f",
      borderColor: "rgba(232, 220, 188, 0.14)",
      borderWidth: 1,
      titleColor: "#e8eee9",
      bodyColor: "#e8eee9",
      boxWidth: 10,
      boxHeight: 2,
      callbacks: {
        title(items) {
          const x = items[0] && items[0].parsed && items[0].parsed.x;
          return x == null ? "" : fmtWhen(x, interval);
        },
        label(ctx) {
          return `${ctx.dataset.label}: ${fmtValue(ctx.dataset.fmt, ctx.parsed.y)}`;
        },
      },
    };
  }

  async function refresh() {
    const token = ++seq;
    const range = current;
    app.setAttribute("aria-busy", "true");
    setStatus("Buscando cotações…");
    try {
      const model = await load(PERIODS[range]);
      if (token !== seq) return;
      last = model;
      painted = range;
      paint(model);
      if (typeof Chart !== "undefined") {
        setStatus(`Atualizado às ${clock()}, horário de Brasília.`);
      }
    } catch (err) {
      if (token !== seq) return;
      if (painted !== range) clearView();
      setStatus(err instanceof Error ? err.message : "Não foi possível buscar as cotações.");
    }
    if (token === seq) app.setAttribute("aria-busy", "false");
  }

  function arm() {
    clearInterval(timer);
    if (document.hidden) return;
    timer = setInterval(refresh, REFRESH_MS);
  }

  function updatePosition(model) {
    const section = document.querySelector("#position");
    const shares = parseShares(document.querySelector("#shares").value);
    if (!model || shares == null) {
      section.hidden = true;
      return;
    }
    section.hidden = false;
    const brl0 = model.rows[0].brl;
    const brl1 = model.rows[model.rows.length - 1].brl;
    const usd0 = model.stock[0].v;
    const usd1 = model.stock[model.stock.length - 1].v;
    setCard("pos-brl", fmtValue("brl", shares * brl1), movement("brl", shares * brl0, shares * brl1));
    setCard("pos-usd", fmtValue("usd", shares * usd1), movement("usd", shares * usd0, shares * usd1));
  }

  document.querySelector(".periods").addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-range]");
    if (!btn || !PERIODS[btn.dataset.range]) return;
    current = btn.dataset.range;
    for (const el of document.querySelectorAll(".periods button")) {
      el.setAttribute("aria-pressed", el === btn ? "true" : "false");
    }
    arm();
    refresh();
  });

  const sharesInput = document.querySelector("#shares");
  try {
    sharesInput.value = localStorage.getItem(SHARES_KEY) || "";
  } catch {
    // private mode: the field still works for this tab
  }
  sharesInput.addEventListener("input", () => {
    try {
      localStorage.setItem(SHARES_KEY, sharesInput.value);
    } catch {
      // ignore quota or private mode
    }
    updatePosition(last);
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      clearInterval(timer);
      return;
    }
    arm();
    refresh();
  });

  arm();
  refresh();
}

if (typeof document !== "undefined") init();
