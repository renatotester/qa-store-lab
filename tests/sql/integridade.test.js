// Testes de banco de dados: exercita a loja pela API e depois confere o banco com SQL puro.
// Sobe a aplicação em memória do processo, com um banco SQLite temporário só deste teste.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'qastore-sql-'));
process.env.DB_PATH = path.join(pasta, 'loja.db');
process.env.TOKEN_SECRET = 'teste-sql';

const banco = require('../../src/db');
const { criarApp } = require('../../src/app');

// Lê sql/verificacoes.sql e separa cada consulta pelo comentário "-- @nome:".
function lerVerificacoes() {
  const texto = fs.readFileSync(path.join(__dirname, '..', '..', 'sql', 'verificacoes.sql'), 'utf8');
  return texto
    .split(/^-- @nome: /m)
    .slice(1)
    .map((bloco) => {
      const [nome, ...resto] = bloco.split('\n');
      return { nome: nome.trim(), sql: resto.join('\n').trim() };
    });
}

let db, servidor, url;

async function chamar(metodo, caminho, corpo, token) {
  const resp = await fetch(url + caminho, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: corpo && JSON.stringify(corpo),
  });
  return { status: resp.status, corpo: await resp.json() };
}

const login = async (email) => (await chamar('POST', '/api/auth/login', { email, senha: 'Senha@123' })).corpo.token;
const estoque = (sku) => db.prepare('SELECT estoque FROM products WHERE sku = ?').get(sku).estoque;

before(async () => {
  db = banco.abrir();
  servidor = criarApp(db).listen(0);
  await new Promise((ok) => servidor.once('listening', ok));
  url = `http://127.0.0.1:${servidor.address().port}`;
});

after(() => {
  servidor.close();
  db.close();
  fs.rmSync(pasta, { recursive: true, force: true });
});

describe('Banco de dados · efeitos das operações', () => {
  it('compra grava pedido, itens e baixa o estoque', async () => {
    const token = await login('ana@qastore.dev');
    const antes = estoque('MOU-002');
    const r = await chamar('POST', '/api/orders', { itens: [{ produtoId: 2, qtd: 3 }] }, token);
    assert.equal(r.status, 201);

    const pedido = db.prepare('SELECT * FROM orders WHERE id = ?').get(r.corpo.id);
    assert.equal(pedido.status, 'CONFIRMADO');
    assert.equal(pedido.total, 3 * 8990, 'R$ 269,70 tem frete grátis');
    const itens = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(r.corpo.id);
    assert.deepEqual(itens.map(({ product_id, qtd, preco_unit }) => ({ product_id, qtd, preco_unit })), [
      { product_id: 2, qtd: 3, preco_unit: 8990 },
    ]);
    assert.equal(estoque('MOU-002'), antes - 3);
  });

  it('cancelamento devolve o estoque e muda o status', async () => {
    const token = await login('ana@qastore.dev');
    const antes = estoque('HDS-003');
    const { corpo: pedido } = await chamar('POST', '/api/orders', { itens: [{ produtoId: 3, qtd: 2 }] }, token);
    assert.equal(estoque('HDS-003'), antes - 2);
    await chamar('POST', `/api/orders/${pedido.id}/cancel`, null, token);
    assert.equal(estoque('HDS-003'), antes);
    assert.equal(db.prepare('SELECT status FROM orders WHERE id = ?').get(pedido.id).status, 'CANCELADO');
  });

  it('pedido recusado não deixa rastro no banco (transação desfeita)', async () => {
    const token = await login('bruno@qastore.dev');
    const pedidosAntes = db.prepare('SELECT COUNT(*) AS n FROM orders').get().n;
    const mouseAntes = estoque('MOU-002');
    // mouse tem estoque, mas o hub (id 12) está esgotado: o pedido inteiro deve falhar.
    const r = await chamar('POST', '/api/orders', { itens: [{ produtoId: 2, qtd: 1 }, { produtoId: 12, qtd: 1 }] }, token);
    assert.equal(r.status, 409);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n, pedidosAntes);
    assert.equal(estoque('MOU-002'), mouseAntes, 'o mouse não pode ter baixado');
  });

  it('20 compras simultâneas de um produto com 5 unidades: vende exatamente 5', async () => {
    const tokens = await Promise.all([login('ana@qastore.dev'), login('bruno@qastore.dev')]);
    const respostas = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        chamar('POST', '/api/orders', { itens: [{ produtoId: 11, qtd: 1 }] }, tokens[i % 2])
      )
    );
    const vendidos = respostas.filter((r) => r.status === 201).length;
    assert.equal(vendidos, 5, `vendeu ${vendidos} microfones`);
    assert.equal(estoque('MIC-011'), 0);
  });

  it('cadastro grava e-mail normalizado e senha com hash', async () => {
    const r = await chamar('POST', '/api/auth/register', { nome: 'Dani', email: '  DANI@QAStore.dev ', senha: 'Dani@2026' });
    assert.equal(r.status, 201);
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(r.corpo.usuario.id);
    assert.equal(u.email, 'dani@qastore.dev');
    assert.ok(!u.senha_hash.includes('Dani@2026'));
  });
});

describe('Banco de dados · verificações de integridade (sql/verificacoes.sql)', () => {
  // Roda depois das operações acima: o banco já tem pedidos, cancelamentos e cadastros.
  for (const { nome, sql } of lerVerificacoes()) {
    it(nome, () => {
      const inconsistencias = db.prepare(sql).all();
      assert.deepEqual(inconsistencias, [], `${inconsistencias.length} linha(s) inconsistente(s)`);
    });
  }
});
