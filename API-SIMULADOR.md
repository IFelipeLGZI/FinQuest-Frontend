# Contrato da API do Simulador (front ↔ back)

O front já está pronto para estas rotas. Se alguma mudar, ajuste só
`src/app/services/simulador.service.ts` (constante `SIMULADOR_API`).

**Moeda:** tudo é pago com as **mesmas moedas do jogo** (`/carteiras`), as mesmas da loja de vidas.
O backend converte o preço real (R$) para moedas e devolve `preco` já em moedas.

**Cotações reais:** buscadas pelo **backend** (a chave da API de cotações não pode ir para o front).
Guarde em cache por alguns minutos: o front pede a lista de novo a cada 60 s.

## GET `/ativos`
```json
[
  { "ticker": "PETR4",  "nome": "Petrobras PN",     "tipo": "ACAO",       "preco": 38.50, "variacaoDia": 1.2 },
  { "ticker": "MXRF11", "nome": "Maxi Renda FII",   "tipo": "FII",        "preco": 9.80,  "variacaoDia": 0.2 },
  { "ticker": "SELIC",  "nome": "Tesouro Selic",    "tipo": "RENDA_FIXA", "preco": 15.00, "variacaoDia": 0.04 }
]
```
`tipo`: `ACAO` | `FII` | `RENDA_FIXA`. `variacaoDia` em % (pode ser `null`).

## GET `/simulador/{jogadorId}/carteira`
```json
{ "posicoes": [
  { "ticker": "PETR4", "nome": "Petrobras PN", "tipo": "ACAO", "quantidade": 3, "precoMedio": 36.10, "precoAtual": 38.50 }
] }
```
(Uma lista direta `[ ... ]` também é aceita.) O saldo de moedas vem de `GET /carteiras/{id}`.

## POST `/simulador/{jogadorId}/comprar` e `/simulador/{jogadorId}/vender`
Corpo: `{ "ticker": "PETR4", "quantidade": 2 }`

O servidor deve, **numa única transação**:
- usar o preço atual do servidor (nunca um preço enviado pelo front);
- na compra: conferir saldo, debitar `preco × quantidade` da carteira e somar a posição (recalcular preço médio);
- na venda: conferir a quantidade, creditar as moedas e diminuir a posição.

Respostas: `200/201` em caso de sucesso; `400` (ou `409`) para moedas/quantidade insuficientes ou ticker inválido.
Depois do sucesso, o front relê `/carteiras/{id}` e a carteira do simulador.
