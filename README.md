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

Fonte: Yahoo Finance, `UBER` e `BRL=X`, no endpoint não oficial `query1.finance.yahoo.com/v8/finance/chart/{symbol}`. `api/chart.js` só encaminha esses dois símbolos e responde com `Cache-Control: public, s-maxage=60, stale-while-revalidate=30`.

**Minhas ações** guarda a quantidade neste navegador. Com ela preenchida, a página mostra a posição em reais e em dólar, e quanto ela variou no período.

## Local

```bash
npx vercel dev
```

Abra o endereço que o CLI mostrar. A conta do cruzamento, sem navegador: `node check.mjs`.

## Publicar

Ligue o repositório na Vercel, ou rode `npx vercel`. Não há build: a raiz é o site e `api/chart.js` é a função.

Isto não é recomendação de investimento. O preço em reais é o último negócio em dólar vezes o último câmbio conhecido naquele momento.
