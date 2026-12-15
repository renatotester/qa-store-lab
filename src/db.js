// Banco SQLite usando o módulo nativo do Node (node:sqlite), sem dependências.
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { hashSenha } = require('./auth');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'loja.db');

const ESQUEMA = `
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  nome          TEXT    NOT NULL,
  email         TEXT    NOT NULL UNIQUE,
  senha_hash    TEXT    NOT NULL,
  criado_em     TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS products (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  sku        TEXT    NOT NULL UNIQUE,
  nome       TEXT    NOT NULL,
  categoria  TEXT    NOT NULL,
  preco      INTEGER NOT NULL CHECK (preco > 0),
  estoque    INTEGER NOT NULL,
  icone      TEXT    NOT NULL,
  descricao  TEXT    NOT NULL
);
CREATE TABLE IF NOT EXISTS coupons (
  codigo          TEXT    PRIMARY KEY,
  percentual      INTEGER NOT NULL CHECK (percentual BETWEEN 1 AND 90),
  minimo          INTEGER NOT NULL DEFAULT 0,
  primeira_compra INTEGER NOT NULL DEFAULT 0,
  ativo           INTEGER NOT NULL DEFAULT 1,
  expira_em       TEXT
);
CREATE TABLE IF NOT EXISTS orders (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  status     TEXT    NOT NULL CHECK (status IN ('CONFIRMADO','CANCELADO')),
  cupom      TEXT,
  subtotal   INTEGER NOT NULL,
  desconto   INTEGER NOT NULL,
  frete      INTEGER NOT NULL,
  total      INTEGER NOT NULL,
  criado_em  TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS order_items (
  order_id    INTEGER NOT NULL REFERENCES orders(id),
  product_id  INTEGER NOT NULL REFERENCES products(id),
  qtd         INTEGER NOT NULL CHECK (qtd > 0),
  preco_unit  INTEGER NOT NULL,
  PRIMARY KEY (order_id, product_id)
);
`;

const PRODUTOS = [
  ['TEC-001', 'Teclado mecânico ABNT2', 'Periféricos', 34990, 15, '⌨️', 'Switches táteis, layout brasileiro com Ç.'],
  ['MOU-002', 'Mouse sem fio', 'Periféricos', 8990, 40, '🖱️', 'Sensor de 4000 DPI e bateria para 3 meses.'],
  ['HDS-003', 'Headset com microfone', 'Áudio', 19990, 25, '🎧', 'Som estéreo e microfone com redução de ruído.'],
  ['MON-004', 'Monitor 24" Full HD', 'Monitores', 89900, 8, '🖥️', 'Painel IPS de 75 Hz com bordas finas.'],
  ['CAM-005', 'Webcam 1080p', 'Vídeo', 24990, 12, '📷', 'Foco automático para reuniões e lives.'],
  ['CAB-006', 'Cabo USB-C 2 m', 'Acessórios', 5000, 100, '🔌', 'Carregamento rápido e transferência de dados.'],
  ['SUP-007', 'Suporte para notebook', 'Acessórios', 12990, 30, '💻', 'Alumínio, regulagem de altura em 6 níveis.'],
  ['CXS-008', 'Caixa de som Bluetooth', 'Áudio', 15990, 20, '🔊', 'Resistente a respingos, 12 h de bateria.'],
  ['SSD-009', 'SSD 1 TB NVMe', 'Armazenamento', 45990, 10, '💾', 'Leitura de até 3500 MB/s.'],
  ['PAD-010', 'Mousepad grande', 'Acessórios', 5990, 60, '🟦', '90 x 40 cm com base antiderrapante.'],
  ['MIC-011', 'Microfone condensador', 'Áudio', 39990, 5, '🎙️', 'Captação cardioide, conexão USB.'],
  ['HUB-012', 'Hub USB 7 portas', 'Acessórios', 9990, 0, '🧩', 'Produto esgotado, usado para testar estoque zero.'],
];

const CUPONS = [
  // codigo, percentual, minimo, primeira_compra, ativo, expira_em
  ['QA10', 10, 10000, 0, 1, '2099-12-31T23:59:59Z'],
  ['BEMVINDO15', 15, 0, 1, 1, null],
  ['EXPIRADO20', 20, 0, 0, 1, '2020-01-01T00:00:00Z'],
  ['DESATIVADO', 30, 0, 0, 0, null],
];

const USUARIOS = [
  ['Ana Cliente', 'ana@qastore.dev', 'Senha@123'],
  ['Bruno Testador', 'bruno@qastore.dev', 'Senha@123'],
];

function abrir() {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(ESQUEMA);
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM products').get();
  if (n === 0) popular(db);
  return db;
}

function popular(db) {
  const p = db.prepare(
    'INSERT INTO products (sku, nome, categoria, preco, estoque, icone, descricao) VALUES (?,?,?,?,?,?,?)'
  );
  const c = db.prepare(
    'INSERT INTO coupons (codigo, percentual, minimo, primeira_compra, ativo, expira_em) VALUES (?,?,?,?,?,?)'
  );
  const u = db.prepare('INSERT INTO users (nome, email, senha_hash) VALUES (?,?,?)');
  db.exec('BEGIN');
  for (const linha of PRODUTOS) p.run(...linha);
  for (const linha of CUPONS) c.run(...linha);
  for (const [nome, email, senha] of USUARIOS) u.run(nome, email, hashSenha(senha));
  db.exec('COMMIT');
}

// Volta o banco ao estado inicial (usado pelos testes para ter dados previsíveis).
function resetar(db) {
  db.exec(`
    BEGIN;
    DELETE FROM order_items; DELETE FROM orders; DELETE FROM coupons;
    DELETE FROM products; DELETE FROM users;
    DELETE FROM sqlite_sequence;
    COMMIT;
  `);
  popular(db);
}

module.exports = { abrir, resetar, DB_PATH };
