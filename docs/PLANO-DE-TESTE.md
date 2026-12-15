# Plano de teste · QA Store

| Item | Descrição |
|---|---|
| **Produto** | QA Store: loja virtual com catálogo, carrinho, cupons, checkout e pedidos |
| **Versão** | 1.0.0 |
| **Responsável** | Renato (QA) |
| **Referência** | Estrutura inspirada na IEEE 829 / ISO/IEC/IEEE 29119-3 |

## 1. Objetivo

Garantir que um cliente consiga **encontrar produtos, montar o carrinho, aplicar cupons e comprar** com os valores corretos, sem vender o que não tem em estoque e sem acessar dados de outros clientes. A loja deve continuar rápida com dezenas de usuários ao mesmo tempo.

## 2. Escopo

**Dentro do escopo**
- Regras de preço: subtotal, desconto, frete grátis a partir de R$ 200,00 e arredondamento em centavos.
- Cupons: válido, expirado, desativado, inexistente, valor mínimo e primeira compra.
- Estoque: baixa na compra, devolução no cancelamento, produto esgotado e compras simultâneas.
- Autenticação e autorização: cadastro, login, token, sessão expirada e acesso a pedido de outro cliente.
- Contrato da API: formato das respostas (JSON Schema) e padrão de erros.
- Segurança básica: cabeçalhos HTTP, SQL injection, enumeração de usuários e senhas com hash.
- Interface: fluxos completos no navegador, incluindo celular (iPhone X).
- Performance: tempo de resposta e taxa de erro sob carga.

**Fora do escopo**
- Pagamento real (a loja é de demonstração).
- Testes de acessibilidade aprofundados (já cobertos no projeto [qa-acessibilidade](https://github.com/renatotester/qa-acessibilidade)).
- Navegadores além de Chrome e Electron.

## 3. Estratégia: pirâmide de testes

| Camada | Ferramenta | O que cobre | Por que nesta camada |
|---|---|---|---|
| **Unidade** | `node:test` | Regras de preço, frete, cupom, senha e token | Milissegundos por teste; testa todos os valores-limite sem subir servidor |
| **Banco de dados** | `node:test` + SQL | Efeito das operações nas tabelas e 10 consultas de integridade | Prova que o que a tela mostra é o que ficou gravado |
| **API** | Postman + Newman | 49 requisições: contrato, regras, autorização e segurança | Rápido e estável; cobre o que a tela não deixa fazer (JSON quebrado, token adulterado) |
| **E2E** | Cypress | 37 cenários de tela, com validação no banco via `cy.task` | Só os fluxos que o cliente realmente faz |
| **Carga** | k6 | Três perfis de usuário ao mesmo tempo, com critérios de aceite | Garante a performance a cada versão |

**Prova de regressão.** Um "modo bug" (`BUGS=frete,estoque,cupom,lento`) injeta quatro defeitos reais. O pipeline liga um de cada vez e exige que pelo menos uma suíte falhe. Isso mede a **eficácia** dos testes, e não só se eles passam.

## 4. Técnicas de teste aplicadas

| Técnica | Onde |
|---|---|
| Análise de valor-limite | Frete (R$ 199,99 / R$ 200,00 / R$ 200,01), quantidade (0, 1, 10, 11), valor mínimo do cupom |
| Partição de equivalência | Senhas fortes e fracas, quantidades válidas e inválidas |
| Tabela de decisão | Cupons: expirado, desativado, inexistente e abaixo do mínimo, cada um com a sua mensagem |
| Teste baseado em dados | Login com 10 combinações lidas de `postman/dados/logins.json` |
| Teste de transição de estado | Pedido: CONFIRMADO → CANCELADO, sem cancelamento duplo |
| Teste de concorrência | 20 compras simultâneas de um produto com 5 unidades |
| Teste negativo e de segurança | JSON malformado, token adulterado, SQL injection, acesso a pedido de outro cliente (OWASP API1) |
| Teste exploratório | Sessões que geraram os BUG-01 a BUG-03 ([BUGS.md](BUGS.md)) |

## 5. Ambiente e dados

- **Local:** `npm run start:teste` sobe a loja com um banco separado (`data/teste.db`) e com a rota de reset ligada.
- **Docker:** `docker compose up -d loja --wait`.
- **CI:** GitHub Actions (Ubuntu, Node 24).
- **Massa de dados:** 12 produtos, 4 cupons e 2 clientes, recriados antes de cada teste pela rota `POST /api/test/reset`. Essa rota só existe quando `TEST_RESET_TOKEN` está definido e exige o token no cabeçalho.

## 6. Critérios de entrada e saída

**Entrada:** o build sobe e responde `GET /api/health` com 200.

**Saída (a versão pode ir para produção):**
- 100% dos testes de unidade, banco, API e E2E passando;
- k6: p95 < 500 ms, p99 < 1 s, erro < 1% e checks > 99%;
- os 4 bugs da prova de regressão detectados;
- nenhum bug de severidade alta aberto.

## 7. Riscos

| Risco | Mitigação |
|---|---|
| Testes E2E instáveis (*flaky*) | Seletores `data-cy`, nenhum `cy.wait(tempo)`, banco resetado por teste, 1 nova tentativa só no CI |
| Dados de um teste afetando outro | Reset antes de cada teste; cada suíte de banco usa um arquivo SQLite próprio |
| Testes que passam sem verificar nada | Prova de regressão com bugs injetados |
| Carga em ambiente compartilhado | O k6 roda só contra a loja local do CI, nunca contra a produção |

## 8. Entregáveis

- [Casos de teste](CASOS-DE-TESTE.md) e [relatórios de bug](BUGS.md)
- Coleção Postman importável: [`postman/`](../postman)
- Consultas SQL de integridade: [`sql/verificacoes.sql`](../sql/verificacoes.sql)
- Painel com os relatórios de cada execução: <https://renatotester.github.io/qa-store-lab/>
