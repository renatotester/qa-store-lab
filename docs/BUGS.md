# Relatórios de bug · QA Store

Defeitos **reais** encontrados pela automação enquanto a suíte era escrita. Cada um tem um teste que o pegou, foi corrigido e ganhou proteção contra regressão.

| ID | Título | Severidade | Prioridade | Encontrado por | Status |
|---|---|---|---|---|---|
| [BUG-01](#bug-01) | Resposta de JSON malformado sem os cabeçalhos de segurança | Média | Alta | API (Newman) | Corrigido |
| [BUG-02](#bug-02) | Cadastro recusa e-mail com espaços que o login aceita | Baixa | Média | Banco (SQL) | Corrigido |
| [BUG-03](#bug-03) | Tela continua mostrando "Confirmado" depois de cancelar o pedido | Média | Alta | E2E (Cypress) | Corrigido |

---

## BUG-01

**Resposta de JSON malformado sai sem os cabeçalhos de segurança**

| Campo | Valor |
|---|---|
| Severidade | Média (segurança) |
| Ambiente | Local, Node 26, Newman 6 |
| Componente | API: middleware HTTP |
| Teste que encontrou | Verificação global da coleção Postman: `[global] cabeçalhos de segurança presentes` |

**Passos para reproduzir**
1. Suba a loja: `npm run start:teste`.
2. Envie um corpo inválido:
   ```bash
   curl -i -X POST http://localhost:3000/api/auth/login \
     -H "Content-Type: application/json" -d '{"email": "ana@qastore.dev", '
   ```

**Resultado esperado:** 400 com `X-Content-Type-Options: nosniff` e `X-Frame-Options: DENY`, como todas as outras respostas.

**Resultado obtido:** 400 **sem** os dois cabeçalhos.

**Causa:** o leitor de JSON (`express.json`) era registrado antes do middleware de cabeçalhos. Quando a leitura falhava, a requisição ia direto para o tratamento de erro e pulava os cabeçalhos.

**Correção:** os cabeçalhos passaram a ser aplicados antes do `express.json` ([src/app.js](../src/app.js)).

**Por que só a automação pegou:** pela tela é impossível mandar um JSON quebrado. O teste global roda em **todas** as 49 requisições, inclusive as negativas.

---

## BUG-02

**Cadastro recusa e-mail com espaços que o login aceita**

| Campo | Valor |
|---|---|
| Severidade | Baixa (usabilidade e consistência) |
| Componente | API: `POST /api/auth/register` |
| Teste que encontrou | `tests/sql/integridade.test.js`: "cadastro grava e-mail normalizado e senha com hash" |

**Passos para reproduzir**
1. `POST /api/auth/register` com `{"nome":"Dani","email":"  DANI@QAStore.dev ","senha":"Dani@2026"}`.

**Resultado esperado:** 201, com o e-mail gravado como `dani@qastore.dev`, porque o login já aceita espaços e maiúsculas.

**Resultado obtido:** 422 `E-mail inválido.`

**Impacto:** quem copia e cola o e-mail costuma levar um espaço junto e não consegue se cadastrar, mesmo que o login aceite o mesmo texto.

**Correção:** o e-mail é normalizado (`trim` + minúsculas) **antes** da validação.

**Regressão:** requisição `REGRESSÃO BUG-02` na coleção Postman.

---

## BUG-03

**Tela continua mostrando "Confirmado" depois de cancelar o pedido**

| Campo | Valor |
|---|---|
| Severidade | Média (o cliente acha que o cancelamento falhou e tenta de novo) |
| Componente | Front-end: tela de pedido |
| Teste que encontrou | Cypress `CT-32 · cancelar pedido devolve o estoque (tela + banco)` |

**Passos para reproduzir**
1. Entre como `ana@qastore.dev` e faça um pedido.
2. Abra o pedido e clique em **Cancelar pedido** → **OK**.

**Resultado esperado:** o status muda para "Cancelado" e o botão some.

**Resultado obtido:** aparece o aviso "Pedido cancelado", mas o status continua "Confirmado" e o botão continua na tela. No banco, o pedido **está** cancelado.

**Causa:** depois de cancelar, a tela fazia `location.hash = '#/pedido/ID'`, que é o mesmo endereço já aberto. O navegador não dispara `hashchange` quando o endereço não muda, então a tela não era redesenhada.

**Correção:** a tela de pedido é redesenhada diretamente após o cancelamento ([public/app.js](../public/app.js)).

**Por que o teste pegou:** o CT-32 confere a tela **e** o banco. Um teste só de API passaria, porque o cancelamento funcionava no servidor.

---

## Modelo usado

Os relatórios seguem o modelo do formulário de bug do repositório ([.github/ISSUE_TEMPLATE/bug.yml](../.github/ISSUE_TEMPLATE/bug.yml)): título, severidade, ambiente, passos, esperado × obtido, evidência e causa.
