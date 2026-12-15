# Casos de teste e rastreabilidade · QA Store

## Regras de negócio (requisitos)

| ID | Regra |
|---|---|
| RN-01 | Frete de R$ 19,90; grátis para subtotal **a partir de** R$ 200,00 (antes do desconto) |
| RN-02 | Cupom QA10: 10% para compras a partir de R$ 100,00 |
| RN-03 | Cupom BEMVINDO15: 15% só na primeira compra do cliente |
| RN-04 | Cupom expirado, desativado ou inexistente é recusado com mensagem específica |
| RN-05 | De 1 a 10 unidades por produto; o mesmo produto não pode se repetir no carrinho |
| RN-06 | Não é possível vender mais do que o estoque, nem com compras simultâneas |
| RN-07 | Cancelar o pedido devolve o estoque; um pedido não pode ser cancelado duas vezes |
| RN-08 | Só o dono vê e cancela o próprio pedido |
| RN-09 | Senha com 8+ caracteres, maiúscula, minúscula, número e símbolo; guardada com hash |
| RN-10 | Login não revela se o e-mail existe (mesma mensagem nos dois casos) |
| RN-11 | Catálogo com busca sem diferenciar maiúsculas e filtro por categoria |
| RN-12 | Respostas da API em até 500 ms (p95) com carga |

## Matriz de rastreabilidade

| Regra | Unidade | Banco (SQL) | API (Postman) | E2E (Cypress) | Carga (k6) |
|---|:-:|:-:|:-:|:-:|:-:|
| RN-01 Frete | ✔ 6 limites | ✔ consulta de frete | ✔ 3 e 4 cabos | ✔ CT-11, CT-12 | ✔ check do total |
| RN-02 QA10 | ✔ mínimo | — | ✔ aplica e mínimo | ✔ CT-13, CT-14 | ✔ cotação |
| RN-03 Primeira compra | ✔ | ✔ uso único | ✔ 1ª e 2ª compra | ✔ CT-20 | — |
| RN-04 Cupons inválidos | ✔ | ✔ cupom expirado | ✔ 3 casos | ✔ CT-14 (4 casos) | — |
| RN-05 Quantidade | ✔ 11 valores | — | ✔ 0, 11, 1.5, duplicado | ✔ CT-17, CT-18 | — |
| RN-06 Estoque | — | ✔ 20 compras simultâneas | ✔ esgotado e 6 de 5 | ✔ CT-05, CT-21 | ✔ compra e cancela |
| RN-07 Cancelamento | — | ✔ devolução | ✔ cancela 2× | ✔ CT-32, CT-33 | ✔ |
| RN-08 Autorização | ✔ token adulterado | — | ✔ Bruno × pedido da Ana | ✔ CT-34 | — |
| RN-09 Senha | ✔ 10 senhas | ✔ hash no banco | ✔ cadastro inválido | ✔ CT-26 | — |
| RN-10 Enumeração | — | — | ✔ mensagens iguais | ✔ CT-24 | — |
| RN-11 Catálogo | — | — | ✔ busca, filtro, SQLi | ✔ CT-01 a CT-09 | ✔ navegação |
| RN-12 Performance | — | — | ✔ < 800 ms por requisição | — | ✔ thresholds |

## Cenários E2E (Cypress)

| ID | Cenário | Arquivo |
|---|---|---|
| CT-01 a CT-09 | Lista, busca, sem resultado, filtro, esgotado, detalhe, API fora do ar (`cy.intercept`), API lenta, celular | `01-catalogo.cy.js` |
| CT-10 a CT-18 | Contador, totais, limite do frete, cupom válido, 4 cupons inválidos, remover, persistência após recarregar, limite de 10, quantidade inválida | `02-carrinho.cy.js` |
| CT-19 a CT-22 | Login no meio da compra, compra completa conferida no banco, estoque comprado por outro cliente, botão travado contra pedido duplicado | `03-checkout.cy.js` |
| CT-23 a CT-29 | Login, senha errada, sair, validação por campo, e-mail em uso, cadastro gravado no banco, token adulterado | `04-autenticacao.cy.js` |
| CT-30 a CT-34 | Sem pedidos, ordem da lista, cancelar (tela + banco), desistir do cancelamento, pedido de outro cliente | `05-pedidos.cy.js` |

## Exemplo em Gherkin (CT-20)

```gherkin
Funcionalidade: Checkout
  Cenário: Compra completa com cupom de primeira compra
    Dado que a cliente "ana@qastore.dev" está logada e nunca comprou
    E o carrinho tem 2 "Mouse sem fio" e 1 "Cabo USB-C 2 m"
    Quando ela aplica o cupom "BEMVINDO15" e finaliza a compra
    Então vê "Pedido confirmado" com total de R$ 195,33 e frete grátis
    E o pedido está gravado no banco como CONFIRMADO com o cupom BEMVINDO15
    E o estoque do mouse baixou de 40 para 38
```
