# 🎯 Roteiro de 5 minutos · QA Store Lab

Este roteiro é para quem vai avaliar o projeto: recrutadores, líderes de QA e pessoas de tecnologia. Não precisa instalar nada; tudo abre no navegador.

---

## Minuto 1 · Veja o resultado

**Abra o [painel de qualidade](https://renatotester.github.io/qa-store-lab/).**

Ele é gerado automaticamente a cada execução do pipeline e mostra:
- o resultado de cada camada de teste: unidade, banco, API, E2E e carga;
- a **pirâmide de testes** com os números reais;
- a **prova de regressão**, que mostra quais testes pegaram cada um dos bugs injetados;
- os **critérios de performance**, cada um com o valor medido.

> 💡 O que isso mostra: o candidato pensa em **estratégia de teste** e em **comunicar resultados**, não só em escrever scripts.

---

## Minuto 2 · Os testes pegam bugs de verdade?

Role o painel até **"Prova de regressão"**.

Testes que sempre passam não provam nada. Por isso o pipeline liga quatro defeitos na loja, um de cada vez:

| Bug injetado | O que quebra | Quem pega |
|---|---|---|
| `frete` | Frete grátis só *acima* de R$ 200 (o certo é *a partir de*) | Teste de **valor-limite** com exatamente R$ 200,00 |
| `estoque` | Vende sem conferir o estoque | Teste de **concorrência** e **consulta SQL** de estoque negativo |
| `cupom` | Aceita cupom vencido | Tabela de decisão de cupons (API e tela) |
| `lento` | Catálogo 350 ms mais lento | **Critério de aceite** do k6 (p95 < 300 ms) |

Se algum bug passar por todas as suítes, o pipeline reprova.

> 💡 O que isso mostra: domínio de **técnicas de teste**, como valor-limite, tabela de decisão e concorrência, e preocupação com a **eficácia** da automação.

---

## Minuto 3 · Bugs reais e como foram reportados

**Abra [docs/BUGS.md](BUGS.md).**

Enquanto a automação era escrita, ela encontrou **3 bugs reais** no código da loja. Cada relatório tem severidade, passos para reproduzir, resultado esperado × obtido, causa e correção:

- **BUG-01 (segurança):** respostas a JSON inválido saíam sem os cabeçalhos de proteção. Pela tela isso é impossível de ver; só o teste de API pegou.
- **BUG-02 (consistência):** o login aceitava o e-mail com espaços, mas o cadastro recusava.
- **BUG-03 (interface):** depois de cancelar um pedido, a tela continuava mostrando "Confirmado". A API estava certa; só o teste que confere **tela e banco** pegou.

> 💡 O que isso mostra: **comunicação clara de defeitos**, a habilidade que aparece em praticamente todas as vagas de QA.

---

## Minuto 4 · As ferramentas que as vagas pedem

| Pedido nas vagas | Onde ver |
|---|---|
| **Cypress** | [Relatório E2E](https://renatotester.github.io/qa-store-lab/e2e/) · [código](../cypress/e2e) com Page Objects, `cy.session`, `cy.intercept` e consultas SQL |
| **Postman / API REST** | [Relatório de API](https://renatotester.github.io/qa-store-lab/api/) · [coleção importável](../postman) com JSON Schema, encadeamento de variáveis e data-driven |
| **SQL** | [Consultas de integridade](../sql/verificacoes.sql), com JOIN, GROUP BY e HAVING |
| **Teste de carga** | [Relatório k6](https://renatotester.github.io/qa-store-lab/carga/) · [script](../k6/carga.js) com 3 cenários e thresholds |
| **CI/CD** | [Pipeline no GitHub Actions](../.github/workflows/qualidade.yml) · [execuções](https://github.com/renatotester/qa-store-lab/actions) |
| **Docker** | [docker-compose.yml](../docker-compose.yml): loja e suítes em contêineres |
| **Documentação de QA** | [Plano de teste](PLANO-DE-TESTE.md) · [casos e rastreabilidade](CASOS-DE-TESTE.md) · [modelo de bug](../.github/ISSUE_TEMPLATE/bug.yml) |

---

## Minuto 5 · Teste você mesmo

1. Abra a **[loja online](https://qa-store-lab.onrender.com/)** (o primeiro acesso pode levar até 1 minuto, porque o servidor gratuito "dorme" sem uso) e entre com `ana@qastore.dev` / `Senha@123`.
2. Coloque **4 "Cabo USB-C"** no carrinho: o total dá exatamente **R$ 200,00** e o frete fica **grátis**. Tire um cabo e o frete volta.
3. Aplique o cupom `EXPIRADO20` e veja a mensagem. Depois tente `BEMVINDO15`.
4. Finalize a compra, abra **Meus pedidos** e cancele.

Cada um desses passos é um caso de teste automatizado: veja a [matriz de rastreabilidade](CASOS-DE-TESTE.md#matriz-de-rastreabilidade).

---

### Em uma frase

> Construí uma loja e a testei como uma equipe de QA faria: **pirâmide de testes** com Cypress, Postman, SQL e k6, **pipeline com critérios de aceite**, **prova de que os testes pegam bugs** e **3 defeitos reais** encontrados, reportados e corrigidos.

**Renato** · [outros projetos de QA no GitHub](https://github.com/renatotester)
