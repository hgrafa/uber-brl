# UBER em Reais

Página estática que mostra a ação da Uber (NYSE) em reais. O câmbio entra no horário de cada negócio da UBER, ou no último dólar já negociado antes dele. Não há interpolação: o dólar quase negocia 24 horas, a ação só no pregão da NYSE.

## O que aparece

- Um seletor de período: 1D, 5D, 1M, 6M e 1A.
- Três cards — UBER em R$, UBER em US$ e USD/BRL — com a variação desde o início do período. O card do câmbio é a última cotação do dólar, que pode ser alguns minutos depois do último negócio da UBER. O card em reais mostra o dólar que entrou naquele preço.
- Gráfico de preço: a linha forte é a UBER em reais. UBER em dólar e USD/BRL vão em linhas finas, cada uma num eixo à direita, porque as escalas não cabem juntas (a ação na casa das dezenas de dólares, o câmbio perto de 5).
- Gráfico de altas e baixas: as três séries em variação percentual desde o primeiro ponto do período, no mesmo eixo. Os pontos marcam a máxima e a mínima.
- Atualização automática a cada 60 segundos.

## Cálculo

Os dois símbolos são pedidos com o mesmo `range` e o mesmo `interval`:

| Período | range | interval |
| --- | --- | --- |
| 1D | `1d` | `5m` |
| 5D | `5d` | `15m` |
| 1M | `1mo` | `1h` |
| 6M | `6mo` | `1d` |
| 1A | `1y` | `1d` |

Para cada horário `t` da UBER com preço `S(t)`:

`UBER_BRL(t) = S(t) × F(t*)`

`t*` é o maior horário do USD/BRL que seja menor ou igual a `t`. Se não houver dólar nesse instante nem antes, o ponto fica de fora. Uma cotação das 10:20 não entra num negócio das 10:15, e o valor entre 10:00 e 10:20 não vira média.

Exemplo: dólar a 5,00 às 10:00 e a 6,00 às 10:20. UBER a US$ 70 às 10:15 vale R$ 350, não R$ 385.

No segundo gráfico, cada série vira `(v / v0 − 1)`. `v0` é o primeiro ponto válido daquela série dentro do período pedido. Barras sem fechamento são ignoradas.

## Fontes

- UBER na NYSE, em dólar: símbolo `UBER`
- Dólar em reais: símbolo `BRL=X` (quantos reais compra um dólar)
- Endpoint: `https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?range=&interval=`

Esse endpoint da Yahoo não é oficial e pode mudar, falhar ou sair do ar. Um pedido real não devolve `Access-Control-Allow-Origin`, então o navegador não consegue chamá-lo direto. A página usa o proxy.

Horários intradiários aparecem em Brasília. No gráfico diário, a data é a do pregão em UTC, para o fechamento da ação e a barra do dólar caírem no mesmo dia.

## Rodar localmente

É preciso Node 22 ou mais novo, sem instalar pacote.

```bash
node dev-proxy.mjs
```

Abra http://127.0.0.1:8787 . O processo serve os arquivos da pasta e encaminha `/v8/finance/chart/...` para a Yahoo. No localhost a página usa esse caminho relativo. A porta pode ser outra com `PORT=9000 node dev-proxy.mjs`.

A conta do cruzamento, sem navegador:

```bash
node check.mjs
```

## GitHub Pages

O workflow [`.github/workflows/pages.yml`](.github/workflows/pages.yml) publica a raiz do repositório a cada push na `main`, com `actions/upload-pages-artifact` e `actions/deploy-pages`.

No GitHub, uma vez: **Settings → Pages → Build and deployment → Source: GitHub Actions**. Sem isso o workflow não conclui. A URL fica no formato `https://hgrafa.github.io/uber-brl/`.

O site publicado não fala com a Yahoo. Ele chama o Worker. Enquanto `PROXY_URL` no topo de `app.js` for o endereço de exemplo, a página no ar não carrega números.

## Worker

O proxy em [`worker/`](worker/) só encaminha `UBER` e `BRL=X`, nos ranges e intervals da tabela acima. A resposta leva `Access-Control-Allow-Origin: *` e `Cache-Control: max-age=60`. O nome no `wrangler.toml` é `uber-brl-proxy`.

Ele não está publicado. Para publicar na sua conta:

```bash
cd worker
npx wrangler login
npx wrangler deploy
```

Copie a URL `https://uber-brl-proxy.<sua-subdomínio>.workers.dev` para a constante `PROXY_URL` em `app.js`, faça commit e deixe o push na `main` republicar o Pages.

A página pede os dados com `cache: "no-store"`, então o refresh de 60 segundos não fica preso no cache do navegador. O cabeçalho do Worker ainda permite que um cache intermediário guarde a resposta por um minuto.

## Aviso

Isto não é recomendação de investimento. A Yahoo pode atrasar, omitir barras ou mudar o formato. O preço em reais não é uma cotação de mercado da ação em BRL: é o produto do último negócio em dólar pelo último câmbio conhecido naquele momento.
