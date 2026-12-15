# 🧪 QA Store Lab

[![Pipeline de qualidade](https://github.com/renatotester/qa-store-lab/actions/workflows/qualidade.yml/badge.svg)](https://github.com/renatotester/qa-store-lab/actions/workflows/qualidade.yml)
![Cypress](https://img.shields.io/badge/E2E-Cypress-17202C?logo=cypress)
![Postman](https://img.shields.io/badge/API-Postman%20%2F%20Newman-FF6C37?logo=postman&logoColor=white)
![k6](https://img.shields.io/badge/Carga-k6-7D64FF?logo=k6&logoColor=white)
![SQL](https://img.shields.io/badge/Banco-SQL-003B57?logo=sqlite)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

> **Portfólio QA · Projeto destaque**
> **Nome:** QA Store Lab: laboratório de testes em todas as camadas
> **Função:** testa uma loja virtual completa (tela, API e banco de dados) com a estratégia de uma equipe de QA real: pirâmide de testes, pipeline com critérios de aceite e prova de que os testes pegam bugs.
> **Habilidades:** Cypress · Postman/Newman · SQL · k6 · Docker · GitHub Actions · plano de teste · relatório de bug · técnicas de teste (valor-limite, tabela de decisão, data-driven)

| 🛒 [Loja online](https://qa-store-lab.onrender.com/) | 📊 [Painel de qualidade](https://renatotester.github.io/qa-store-lab/) | 🎯 [Roteiro de 5 min para recrutadores](docs/ROTEIRO-RECRUTADOR.md) | 📋 [Plano de teste](docs/PLANO-DE-TESTE.md) | 🐞 [Bugs encontrados](docs/BUGS.md) |
|---|---|---|---|---|

---

## O que é

Uma **loja virtual funcional**: catálogo, carrinho, cupons, checkout e pedidos, com API Node/Express e banco SQLite. Ela foi construída para ser **testada como um produto de verdade**.

O foco do projeto não é a loja, e sim **como ela é testada**:

```
                ┌───────────┐
                │   Carga   │  k6 · 3 perfis de usuário · critérios de aceite
              ┌─┴───────────┴─┐
              │      E2E      │  Cypress · 37 cenários · confere tela E banco
            ┌─┴───────────────┴─┐
            │        API        │  Postman/Newman · 49 requisições · 250 verificações
          ┌─┴───────────────────┴─┐
          │   Unidade + Banco SQL  │  node:test · 65 testes · 10 consultas de integridade
          └───────────────────────┘
```

## Destaques

- **🐞 3 bugs reais encontrados pela automação** no próprio código: cabeçalhos de segurança ausentes, e-mail recusado no cadastro e tela que não atualizava depois de cancelar. Todos foram [documentados](docs/BUGS.md) e corrigidos, e cada um ganhou teste de regressão.
- **🧬 Prova de regressão:** o pipeline injeta 4 defeitos (`BUGS=frete|estoque|cupom|lento`) e **reprova se algum passar despercebido**. Isso mede a eficácia dos testes, não só se eles passam.
- **🗄️ SQL de verdade:** os testes de tela consultam o banco (`cy.task`) para confirmar que o pedido foi gravado e que o estoque baixou. Um arquivo de [consultas de integridade](sql/verificacoes.sql) procura dados inconsistentes.
- **🔐 Testes de segurança:** acesso ao pedido de outro cliente (OWASP API1), token adulterado, SQL injection, enumeração de usuários e cabeçalhos HTTP.
- **⚡ Concorrência:** 20 compras simultâneas de um produto com 5 unidades vendem exatamente 5.
- **🐳 Um comando:** `docker compose up` sobe a loja, e as suítes rodam em contêineres.

## Como rodar

Pré-requisito: Node.js 22.13 ou mais novo.

```bash
npm install
npm run start:teste          # loja em http://localhost:3000 (banco de teste)
```

Em outro terminal:

```bash
npm run test:unit            # unidade
npm run test:sql             # banco de dados
npm run test:api             # API (Newman) → relatorios/api/index.html
npm run test:e2e             # Cypress → relatorios/e2e/index.html
npm run cy:open              # Cypress com interface
k6 run k6/carga.js           # carga (precisa do k6 instalado)
```

**Modo bug** (para ver os testes falhando de propósito):

```bash
BUGS=frete,estoque,cupom npm run start:teste
```

**Com Docker** (não precisa de Node):

```bash
docker compose up -d loja --wait
docker compose run --rm api      # Newman
docker compose run --rm carga    # k6
docker compose run --rm e2e      # Cypress
```

**Coleção no Postman:** importe `postman/qa-store.postman_collection.json` e `postman/local.postman_environment.json`.

**Loja online:** <https://qa-store-lab.onrender.com/>. Login de demonstração: `ana@qastore.dev` / `Senha@123`. No plano gratuito do Render a loja "dorme" sem uso, então o primeiro acesso pode levar até 1 minuto.

Para publicar a sua cópia: [![Deploy no Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/renatotester/qa-store-lab)

## Estrutura

```
src/                 API (Express) · regras de negócio · banco SQLite (node:sqlite)
public/              tela da loja (HTML/CSS/JS, seletores data-cy)
tests/unit/          testes de unidade (valor-limite, partição de equivalência)
tests/sql/           testes de banco + execução de sql/verificacoes.sql
postman/             coleções, ambiente e massa de dados (data-driven)
cypress/e2e/         37 cenários · support/paginas = Page Objects · comandos customizados
k6/carga.js          teste de carga com cenários e thresholds
scripts/             servidor de teste · prova de regressão · gerador do painel
docs/                plano de teste · casos e rastreabilidade · bugs · roteiro
.github/workflows/   pipeline: unidade → API ∥ E2E → carga · regressão · Docker · painel
```

## Pipeline

```
unidade ──┬── API (Newman) ──┐
          ├── E2E (Cypress) ─┴── carga (k6) ──┐
          ├── prova de regressão × 4 bugs ────┼── painel (GitHub Pages)
          └── Docker Compose ─────────────────┘
```

Roda a cada push, pull request e toda segunda-feira, para pegar quebras de dependências.

---

Feito por **Renato** · [outros projetos de QA](https://github.com/renatotester)
