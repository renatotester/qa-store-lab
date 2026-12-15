// Monta o painel de qualidade (GitHub Pages) a partir dos artefatos do pipeline.
// Uso: node scripts/gerar-painel.js <pasta-dos-artefatos> <pasta-de-saida>
const fs = require('node:fs');
const path = require('node:path');

const [, , ENTRADA = 'artefatos', SAIDA = 'site'] = process.argv;
const RUN_URL = process.env.RUN_URL || 'https://github.com/renatotester/qa-store-lab/actions';
const REPO = 'https://github.com/renatotester/qa-store-lab';

const ler = (...p) => {
  const f = path.join(ENTRADA, ...p);
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
};
const lerJson = (...p) => {
  const t = ler(...p);
  return t ? JSON.parse(t) : null;
};
const copiar = (de, para) => {
  const origem = path.join(ENTRADA, de);
  if (fs.existsSync(origem)) fs.cpSync(origem, path.join(SAIDA, para), { recursive: true });
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const num = (n) => Number(n).toLocaleString('pt-BR');

fs.rmSync(SAIDA, { recursive: true, force: true });
fs.mkdirSync(SAIDA, { recursive: true });

// ---------- Coleta ----------
const junit = ler('relatorio-unidade', 'junit.xml') || '';
const unidade = {
  total: (junit.match(/<testcase /g) || []).length,
  falhas: (junit.match(/<failure /g) || []).length,
};

const newman = lerJson('relatorio-api', 'resultado.json');
const newmanDD = lerJson('relatorio-api', 'data-driven.json');
const api = newman && {
  requisicoes: newman.run.stats.requests.total,
  verificacoes: newman.run.stats.assertions.total + (newmanDD?.run.stats.assertions.total || 0),
  falhas: newman.run.stats.assertions.failed + (newmanDD?.run.stats.assertions.failed || 0),
  cenariosDados: newmanDD?.run.stats.iterations.total || 0,
};

const moch = lerJson('relatorio-e2e', 'index.json');
const e2e = moch && { total: moch.stats.tests, passou: moch.stats.passes, falhas: moch.stats.failures, segundos: Math.round(moch.stats.duration / 1000) };

const k6 = lerJson('relatorio-carga', 'resumo.json');
const metrica = (nome) => k6?.metrics[nome];
const carga = k6 && {
  requisicoes: metrica('http_reqs').values.count,
  porSegundo: metrica('http_reqs').values.rate,
  p95: metrica('http_req_duration').values['p(95)'],
  erro: metrica('http_req_failed').values.rate,
  vus: metrica('vus_max').values.max,
  pedidos: metrica('pedidos_criados')?.values.count || 0,
  limites: Object.entries(k6.metrics).flatMap(([nome, m]) =>
    Object.entries(m.thresholds || {}).map(([regra, r]) => ({ nome, regra, ok: r.ok, valor: m.values }))
  ),
};

const bugs = ['frete', 'estoque', 'cupom', 'lento'].map((b) => lerJson(`regressao-${b}`, `${b}.json`)).filter(Boolean);
const nomesSuites = ['Unidade', 'Banco (SQL)', 'API (Newman)', 'E2E (Cypress)', 'Carga (k6)'];

copiar('relatorio-api/index.html', 'api/index.html');
copiar('relatorio-e2e', 'e2e');
copiar('relatorio-carga/index.html', 'carga/index.html');

// ---------- HTML ----------
const status = (ok) =>
  ok ? '<span class="st ok"><span aria-hidden="true">✔</span> passou</span>' : '<span class="st falha"><span aria-hidden="true">✖</span> falhou</span>';

const cartao = (titulo, ferramenta, numero, rotulo, detalhe, ok, link) => `
  <article class="cartao">
    <header><h3>${titulo}</h3>${status(ok)}</header>
    <p class="ferr">${ferramenta}</p>
    <p class="numero">${numero}</p>
    <p class="rotulo">${rotulo}</p>
    <p class="detalhe">${detalhe}</p>
    ${link ? `<a href="${link}">Abrir relatório →</a>` : ''}
  </article>`;

const cartoes = [
  cartao('Unidade + Banco', 'node:test · SQL', num(unidade.total), 'testes', 'Regras de preço, frete, cupom, senha, token e integridade do banco com SQL', unidade.total > 0 && unidade.falhas === 0, ''),
  api && cartao('API', 'Postman · Newman', num(api.requisicoes), 'requisições', `${num(api.verificacoes)} verificações, incluindo ${api.cenariosDados} cenários data-driven`, api.falhas === 0, 'api/'),
  e2e && cartao('E2E', 'Cypress', num(e2e.total), 'cenários de tela', `Fluxos completos com validação no banco, em ${e2e.segundos} s`, e2e.falhas === 0, 'e2e/'),
  carga && cartao('Carga', 'k6', `${carga.p95.toFixed(0)} ms`, 'p95 (limite: 500 ms)', `${num(carga.requisicoes)} requisições, até ${carga.vus} usuários simultâneos, ${(carga.erro * 100).toFixed(2)}% de erro`, carga.limites.every((l) => l.ok), 'carga/'),
].filter(Boolean).join('');

const camadas = [
  ['Carga', carga ? `${num(carga.requisicoes)} req.` : '—', 'k6'],
  ['E2E', e2e ? `${e2e.total} cenários` : '—', 'Cypress'],
  ['API', api ? `${api.requisicoes} requisições` : '—', 'Postman/Newman'],
  ['Unidade + Banco', `${unidade.total} testes`, 'node:test + SQL'],
];

const tabelaRegressao = bugs.length
  ? `
  <div class="rolagem"><table>
    <caption>Cada linha liga um defeito de propósito na loja e roda todas as suítes. A suíte que falha é a que pegou o bug.</caption>
    <thead><tr><th scope="col">Bug injetado</th>${nomesSuites.map((s) => `<th scope="col">${s}</th>`).join('')}</tr></thead>
    <tbody>${bugs.map((b) => `
      <tr><th scope="row"><code>${esc(b.bug)}</code><span class="sub">${esc(b.descricao)}</span></th>
      ${nomesSuites.map((n) => {
        const s = b.suites.find((x) => x.nome === n);
        return `<td>${s?.detectou ? '<span class="st ok"><span aria-hidden="true">✔</span> detectou</span>' : '<span class="nada">não detectou</span>'}</td>`;
      }).join('')}</tr>`).join('')}
    </tbody></table></div>`
  : '<p>Sem dados da prova de regressão nesta execução.</p>';

const tabelaLimites = carga
  ? `
  <div class="rolagem"><table>
    <thead><tr><th scope="col">Métrica</th><th scope="col">Critério de aceite</th><th scope="col">Medido</th><th scope="col">Resultado</th></tr></thead>
    <tbody>${carga.limites.map((l) => {
      const v = l.valor;
      const medido = v['p(95)'] !== undefined && l.regra.includes('p(95)') ? `${v['p(95)'].toFixed(1)} ms`
        : v['p(99)'] !== undefined && l.regra.includes('p(99)') ? `${v['p(99)'].toFixed(1)} ms`
        : v.rate !== undefined ? `${(v.rate * 100).toFixed(2)}%` : '—';
      return `<tr><td><code>${esc(l.nome)}</code></td><td><code>${esc(l.regra)}</code></td><td>${medido}</td><td>${status(l.ok)}</td></tr>`;
    }).join('')}</tbody></table></div>`
  : '';

const bugsReais = [
  ['BUG-01', 'Respostas de JSON malformado saíam sem os cabeçalhos de segurança', 'API (Newman): verificação global de cabeçalhos', 'Média'],
  ['BUG-02', 'Login aceitava e-mail com espaços nas pontas, mas o cadastro recusava', 'Banco (SQL): teste de normalização do e-mail', 'Baixa'],
  ['BUG-03', 'Depois de cancelar um pedido a tela continuava mostrando "Confirmado"', 'E2E (Cypress): CT-32', 'Média'],
];

const tudoOk = unidade.falhas === 0 && (!api || api.falhas === 0) && (!e2e || e2e.falhas === 0) && (!carga || carga.limites.every((l) => l.ok));
const agora = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });

const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>QA Store Lab · Painel de qualidade</title>
<meta name="description" content="Resultados do pipeline de testes da QA Store: unidade, banco de dados, API, E2E, carga e prova de regressão.">
<style>
  :root { --fundo:#f6f7f9; --cartao:#fff; --texto:#1d2330; --suave:#5b6475; --borda:#dde1e8; --acento:#1f5fbf; --ok:#1b7a43; --falha:#b3261e; }
  * { box-sizing: border-box; }
  body { margin:0; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background:var(--fundo); color:var(--texto); line-height:1.5; }
  a { color: var(--acento); }
  .topo { background:#fff; border-bottom:1px solid var(--borda); }
  .topo > div, main { max-width:1100px; margin:0 auto; padding:24px 20px; }
  h1 { margin:0 0 4px; font-size:1.8rem; }
  h2 { margin:40px 0 8px; font-size:1.3rem; }
  .lead { color:var(--suave); margin:0; max-width:70ch; }
  .meta { display:flex; flex-wrap:wrap; gap:8px 20px; margin-top:12px; font-size:.9rem; color:var(--suave); }
  .geral { display:inline-flex; gap:8px; align-items:center; font-weight:700; padding:6px 14px; border-radius:999px; margin-top:12px; }
  .geral.ok { background:#e7f5ec; color:var(--ok); } .geral.falha { background:#fdecea; color:var(--falha); }
  .grade { display:grid; gap:16px; grid-template-columns:repeat(auto-fit, minmax(min(240px,100%),1fr)); }
  .cartao { background:var(--cartao); border:1px solid var(--borda); border-radius:12px; padding:18px; display:flex; flex-direction:column; gap:2px; }
  .cartao header { display:flex; justify-content:space-between; align-items:center; gap:8px; }
  .cartao h3 { margin:0; font-size:1rem; }
  .ferr, .rotulo, .detalhe { margin:0; color:var(--suave); font-size:.9rem; }
  .numero { margin:8px 0 0; font-size:2rem; font-weight:700; font-variant-numeric: tabular-nums; }
  .detalhe { margin:6px 0 8px; flex:1; }
  .st { font-size:.85rem; font-weight:600; white-space:nowrap; }
  .st.ok { color:var(--ok); } .st.falha { color:var(--falha); }
  .nada { color:var(--suave); font-size:.85rem; }
  .piramide { display:flex; flex-direction:column; align-items:center; gap:4px; margin:12px 0; }
  .camada { background:#fff; border:1px solid var(--borda); border-left:4px solid var(--acento); border-radius:8px; padding:8px 14px;
    display:flex; justify-content:space-between; gap:12px; font-size:.95rem; max-width:100%; }
  .camada span:last-child { color:var(--suave); }
  .rolagem { overflow-x:auto; position:relative; background:#fff; border:1px solid var(--borda); border-radius:12px; }
  table { border-collapse:collapse; width:100%; font-size:.92rem; }
  caption { text-align:left; padding:12px 14px 0; color:var(--suave); }
  th, td { text-align:left; padding:10px 14px; border-bottom:1px solid var(--borda); vertical-align:top; }
  thead th { font-size:.85rem; color:var(--suave); font-weight:600; }
  tbody tr:last-child > * { border-bottom:0; }
  .sub { display:block; font-weight:400; color:var(--suave); font-size:.85rem; }
  code { background:#eef1f5; padding:1px 6px; border-radius:6px; font-size:.88em; }
  .passos { padding-left:20px; } .passos li { margin-bottom:6px; }
  footer { text-align:center; color:var(--suave); padding:32px 20px; font-size:.9rem; }
</style>
</head>
<body>
<header class="topo"><div>
  <h1>QA Store Lab · Painel de qualidade</h1>
  <p class="lead">Uma loja virtual (API + banco + tela) testada em todas as camadas, do jeito que uma equipe de QA faz numa empresa. Este painel é gerado automaticamente a cada execução do pipeline.</p>
  <p class="geral ${tudoOk ? 'ok' : 'falha'}">${tudoOk ? '<span aria-hidden="true">✔</span> Todas as suítes passaram' : '<span aria-hidden="true">✖</span> Há suítes com falha'}</p>
  <p class="meta"><span>Atualizado em ${agora} (Brasília)</span><a href="https://qa-store-lab.onrender.com/">Abrir a loja online</a><a href="${RUN_URL}">Ver esta execução no GitHub Actions</a><a href="${REPO}">Código e documentação</a><a href="${REPO}/blob/main/docs/ROTEIRO-RECRUTADOR.md">Roteiro de 5 minutos para recrutadores</a></p>
</div></header>
<main>
  <h2>Resultados por camada</h2>
  <div class="grade">${cartoes}</div>

  <h2>Pirâmide de testes</h2>
  <p class="lead">Muitos testes rápidos na base, poucos testes caros no topo.</p>
  <div class="piramide">
    ${camadas.map(([nome, qtd, ferr], i) => `<div class="camada" style="width:${46 + i * 18}%"><strong>${nome}</strong><span>${qtd} · ${ferr}</span></div>`).join('')}
  </div>

  <h2>Prova de regressão: os testes pegam bugs de verdade?</h2>
  <p class="lead">Testes que nunca falham não provam nada. O pipeline liga quatro defeitos de propósito, um de cada vez, e exige que pelo menos uma suíte falhe para cada um.</p>
  ${tabelaRegressao}

  <h2>Bugs reais encontrados pela automação</h2>
  <p class="lead">Enquanto a suíte era escrita, ela encontrou três defeitos no próprio código da loja. Todos foram documentados, corrigidos e ganharam teste de regressão.</p>
  <div class="rolagem"><table>
    <thead><tr><th scope="col">ID</th><th scope="col">Problema</th><th scope="col">Quem encontrou</th><th scope="col">Severidade</th></tr></thead>
    <tbody>${bugsReais.map(([id, p, q, s]) => `<tr><th scope="row">${id}</th><td>${p}</td><td>${q}</td><td>${s}</td></tr>`).join('')}</tbody>
  </table></div>
  <p><a href="${REPO}/blob/main/docs/BUGS.md">Relatórios completos dos bugs →</a></p>

  ${carga ? `<h2>Critérios de aceite de performance (k6)</h2>
  <p class="lead">Se qualquer critério estourar, o k6 encerra com erro e o pipeline reprova a versão.</p>
  ${tabelaLimites}` : ''}

  <h2>Como o pipeline roda</h2>
  <ol class="passos">
    <li><strong>Unidade + Banco:</strong> regras de negócio isoladas e consultas SQL de integridade.</li>
    <li><strong>API</strong> e <strong>E2E</strong> rodam em paralelo depois da unidade.</li>
    <li><strong>Carga</strong> roda só se API e E2E passarem.</li>
    <li><strong>Prova de regressão</strong>: quatro execuções em paralelo, uma por bug injetado.</li>
    <li><strong>Docker Compose</strong>: a mesma loja e as mesmas suítes rodando em contêineres.</li>
    <li>Este painel é publicado no GitHub Pages.</li>
  </ol>
</main>
<footer>QA Store Lab · <a href="${REPO}">github.com/renatotester/qa-store-lab</a></footer>
</body>
</html>`;

fs.writeFileSync(path.join(SAIDA, 'index.html'), html);
console.log(`Painel gerado em ${SAIDA}/index.html`, { unidade, api, e2e: !!e2e, carga: !!carga, bugs: bugs.length });
