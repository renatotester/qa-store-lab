// Prova de regressão (mutation testing manual): com a loja rodando em "modo bug",
// roda cada suíte e registra qual delas DETECTOU o defeito (ou seja, falhou).
// Se nenhuma suíte falhar, o bug passou despercebido → este script falha o CI.
//
// Uso: BUGS=frete node scripts/prova-regressao.js frete   (com a loja já rodando com o mesmo BUGS)
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const bug = process.argv[2];
if (!bug) throw new Error('Informe o bug: frete | estoque | cupom | lento');

const DESCRICAO = {
  frete: 'Frete grátis só ACIMA de R$ 200 (deveria ser a partir de R$ 200, inclusive)',
  estoque: 'Venda sem conferir o estoque (permite estoque negativo)',
  cupom: 'Cupom expirado aceito',
  lento: 'Catálogo 350 ms mais lento (consulta sem índice)',
};

const suites = [
  ['Unidade', 'node', ['--test', 'tests/unit/*.test.js']],
  ['Banco (SQL)', 'node', ['--test', 'tests/sql/*.test.js']],
  ['API (Newman)', 'npx', ['newman', 'run', 'postman/qa-store.postman_collection.json', '-e', 'postman/local.postman_environment.json', '-r', 'cli']],
  // No Cypress, só conta como detecção se o relatório mostrar testes que falharam de verdade
  // (um erro de infraestrutura também faria o comando sair com erro).
  ['E2E (Cypress)', 'npx', ['cypress', 'run', '--config', 'retries=0'], () => {
    const f = 'relatorios/e2e/index.json';
    return fs.existsSync(f) && JSON.parse(fs.readFileSync(f, 'utf8')).stats.failures > 0;
  }],
  // k6 sai com 99 só quando um threshold (critério de aceite) estoura.
  ['Carga (k6)', 'k6', ['run', '-e', 'PERFIL=fumaca', '-e', 'RELATORIO_DIR=relatorios/regressao/k6', 'k6/carga.js'], (r) => r.status === 99],
];

fs.mkdirSync('relatorios/regressao/k6', { recursive: true });
fs.rmSync('relatorios/e2e', { recursive: true, force: true }); // sem relatório antigo para confundir
const resultado = { bug, descricao: DESCRICAO[bug], suites: [] };

for (const [nome, cmd, args, confirmar] of suites) {
  // Antes de cada suíte, volta o banco ao estado inicial.
  spawnSync('curl', ['-s', '-X', 'POST', 'http://localhost:3000/api/test/reset', '-H', 'x-reset-token: reset-local']);
  const inicio = Date.now();
  const r = spawnSync(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32', env: process.env });
  // Suíte que nem rodou (ferramenta ausente) NÃO conta como detecção: seria falso positivo.
  const executou = !r.error && r.status !== 127 && r.status !== 9009;
  if (!executou) {
    console.error(`::error::A suíte "${nome}" não pôde ser executada (${r.error?.message || 'comando não encontrado'}).`);
    process.exitCode = 1;
  }
  const detectou = executou && r.status !== 0 && (!confirmar || confirmar(r));
  if (executou && r.status !== 0 && !detectou) console.error(`::warning::"${nome}" saiu com erro, mas sem teste falhando: não conta como detecção.`);
  resultado.suites.push({ nome, executou, detectou, segundos: Math.round((Date.now() - inicio) / 1000) });
  console.log(`\n>>> ${nome}: ${!executou ? 'NÃO EXECUTOU' : detectou ? 'DETECTOU o bug ✅' : 'não detectou'}\n`);
}

fs.writeFileSync(path.join('relatorios/regressao', `${bug}.json`), JSON.stringify(resultado, null, 2));
console.table(resultado.suites);

if (!resultado.suites.some((s) => s.detectou)) {
  console.error(`::error::O bug "${bug}" passou por TODAS as suítes sem ser detectado.`);
  process.exit(1);
}
console.log(`Bug "${bug}" detectado por: ${resultado.suites.filter((s) => s.detectou).map((s) => s.nome).join(', ')}`);
