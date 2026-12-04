# UBER em Reais

A ação da Uber (NYSE) em reais. Cada negócio usa o último USD/BRL com horário igual ou anterior. O dólar não é interpolado.

`UBER_BRL(t) = S(t) × F(t*)`, onde `t*` é o maior horário do câmbio `≤ t`. Dólar a 5,00 às 10:00 e a 6,00 às 10:20: UBER a US$ 70 às 10:15 vale R$ 350, não R$ 385.

O segundo gráfico é `(v / v0 − 1)` desde o primeiro ponto de cada série. Os dois símbolos usam o mesmo recorte:

| Período | range | interval |
| --- | --- | --- |
| 1D | `1d` | `5m` |
| 5D | `5d` | `15m` |
| 1M | `1mo` | `1h` |
| 6M | `6mo` | `1d` |
| 1A | `1y` | `1d` |

Fonte: Yahoo Finance, `UBER` e `BRL=X`, no endpoint não oficial `query1.finance.yahoo.com/v8/finance/chart/{symbol}`. A resposta não tem CORS. O Worker em `worker/` só encaminha esses dois símbolos e guarda a resposta por 60 segundos na borda.

## Local

O Worker na porta 8787 e qualquer servidor estático na pasta do site. No localhost, `app.js` chama `http://127.0.0.1:8787`.

```bash
cd worker && npx wrangler dev
python3 -m http.server 8080
```

Abra http://127.0.0.1:8080 . A conta do cruzamento, sem navegador: `node check.mjs`.

## Publicar

```bash
cd worker
npx wrangler login
npx wrangler deploy
```

Copie `https://uber-brl-proxy.<subdomínio>.workers.dev` para `PROXY_URL` em `app.js`.

O site: GitHub → Settings → Pages → Build and deployment → Source: **Deploy from a branch**, branch `main`, pasta **/ (root)**. A URL fica `https://hgrafa.github.io/uber-brl/`. Enquanto `PROXY_URL` for o placeholder, a página no ar não carrega números.

Isto não é recomendação de investimento. O preço em reais é o último negócio em dólar vezes o último câmbio conhecido naquele momento.
