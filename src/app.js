const path = require('node:path');
const express = require('express');
const regras = require('./regras');
const auth = require('./auth');
const banco = require('./db');

function criarApp(db = banco.abrir()) {
  const app = express();
  app.disable('x-powered-by');
  // Cabeçalhos de segurança básicos (verificados pelos testes de API).
  // Ficam ANTES do express.json: senão respostas de JSON malformado saem sem eles (BUG-01).
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
    });
    next();
  });
  app.use(express.json({ limit: '20kb' }));

  const erro = (res, status, codigo, mensagem, extra = {}) =>
    res.status(status).json({ erro: { codigo, mensagem, ...extra } });

  const exigirLogin = (req, res, next) => {
    const [, token] = (req.get('authorization') || '').split(' ');
    const userId = auth.lerToken(token);
    if (!userId) return erro(res, 401, 'NAO_AUTENTICADO', 'Faça login para continuar.');
    req.userId = userId;
    next();
  };

  const usuarioPublico = (u) => ({ id: u.id, nome: u.nome, email: u.email });

  // ---------- Saúde ----------
  app.get('/api/health', (req, res) => {
    const { n } = db.prepare('SELECT COUNT(*) AS n FROM products').get();
    res.json({ status: 'ok', produtos: n, versao: require('../package.json').version });
  });

  // ---------- Autenticação ----------
  app.post('/api/auth/register', (req, res) => {
    const { nome, senha } = req.body || {};
    // Normaliza antes de validar, igual ao login (BUG-02: cadastro recusava e-mail com espaços).
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : req.body?.email;
    const campos = {};
    if (typeof nome !== 'string' || nome.trim().length < 2) campos.nome = 'Informe seu nome.';
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      campos.email = 'E-mail inválido.';
    if (!auth.senhaForte(senha))
      campos.senha = 'Use 8+ caracteres com maiúscula, minúscula, número e símbolo.';
    if (Object.keys(campos).length)
      return erro(res, 422, 'DADOS_INVALIDOS', 'Confira os campos.', { campos });

    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email))
      return erro(res, 409, 'EMAIL_EM_USO', 'Este e-mail já está cadastrado.');

    const { lastInsertRowid } = db
      .prepare('INSERT INTO users (nome, email, senha_hash) VALUES (?,?,?)')
      .run(nome.trim(), email, auth.hashSenha(senha));
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(lastInsertRowid);
    res.status(201).json({ token: auth.gerarToken(user.id), usuario: usuarioPublico(user) });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, senha } = req.body || {};
    if (typeof email !== 'string' || typeof senha !== 'string')
      return erro(res, 400, 'REQUISICAO_INVALIDA', 'Envie e-mail e senha.');
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase());
    // Mesma mensagem para e-mail inexistente e senha errada (não revela quem tem conta).
    if (!user || !auth.conferirSenha(senha, user.senha_hash))
      return erro(res, 401, 'CREDENCIAIS_INVALIDAS', 'E-mail ou senha incorretos.');
    res.json({ token: auth.gerarToken(user.id), usuario: usuarioPublico(user) });
  });

  app.get('/api/me', exigirLogin, (req, res) => {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId);
    if (!user) return erro(res, 401, 'NAO_AUTENTICADO', 'Faça login para continuar.');
    res.json(usuarioPublico(user));
  });

  // ---------- Catálogo ----------
  app.get('/api/products', async (req, res) => {
    // Modo bug "lento": simula uma consulta sem índice (regressão de performance).
    if (regras.bugAtivo('lento')) await new Promise((ok) => setTimeout(ok, 350));
    const { busca = '', categoria = '' } = req.query;
    const produtos = db
      .prepare(
        `SELECT * FROM products
         WHERE (? = '' OR nome LIKE '%' || ? || '%' COLLATE NOCASE)
           AND (? = '' OR categoria = ?)
         ORDER BY id`
      )
      .all(String(busca), String(busca), String(categoria), String(categoria));
    res.json(produtos);
  });

  app.get('/api/products/:id', (req, res) => {
    const produto = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(req.params.id));
    if (!produto) return erro(res, 404, 'PRODUTO_NAO_ENCONTRADO', 'Produto não encontrado.');
    res.json(produto);
  });

  app.get('/api/categories', (req, res) => {
    res.json(db.prepare('SELECT DISTINCT categoria FROM products ORDER BY categoria').all().map((r) => r.categoria));
  });

  // ---------- Carrinho / pedido ----------
  // Lê e valida os itens; devolve { itens } ou { falha: [status, codigo, mensagem, extra] }.
  function prepararItens(entrada) {
    if (!Array.isArray(entrada) || entrada.length === 0)
      return { falha: [422, 'CARRINHO_VAZIO', 'Adicione ao menos um produto.'] };
    const ids = new Set();
    const itens = [];
    for (const item of entrada) {
      const id = Number(item?.produtoId);
      const qtd = item?.qtd;
      if (ids.has(id)) return { falha: [422, 'ITEM_DUPLICADO', 'Produto repetido no carrinho.'] };
      ids.add(id);
      if (!regras.quantidadeValida(qtd))
        return {
          falha: [422, 'QUANTIDADE_INVALIDA', `A quantidade deve ser de ${regras.QTD_MIN} a ${regras.QTD_MAX}.`, { produtoId: id }],
        };
      const produto = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
      if (!produto) return { falha: [404, 'PRODUTO_NAO_ENCONTRADO', 'Produto não encontrado.', { produtoId: id }] };
      if (!regras.bugAtivo('estoque') && produto.estoque < qtd)
        return {
          falha: [409, 'ESTOQUE_INSUFICIENTE', `Só há ${produto.estoque} unidade(s) de "${produto.nome}".`, { produtoId: id, disponivel: produto.estoque }],
        };
      itens.push({ produto, qtd, preco: produto.preco });
    }
    return { itens };
  }

  function validarCupom(codigo, subtotal, userId) {
    if (!codigo) return { cupom: null };
    const cupom = db.prepare('SELECT * FROM coupons WHERE codigo = ?').get(String(codigo).trim().toUpperCase());
    const pedidosAnteriores = userId
      ? db.prepare("SELECT COUNT(*) AS n FROM orders WHERE user_id = ? AND status = 'CONFIRMADO'").get(userId).n
      : 0;
    const codigoErro = regras.erroDoCupom(cupom, { subtotal, pedidosAnteriores });
    const mensagens = {
      CUPOM_INVALIDO: 'Cupom inválido.',
      CUPOM_EXPIRADO: 'Este cupom expirou.',
      CUPOM_MINIMO: `Este cupom exige compra mínima de R$ ${((cupom?.minimo || 0) / 100).toFixed(2).replace('.', ',')}.`,
      CUPOM_PRIMEIRA_COMPRA: 'Cupom válido apenas na primeira compra.',
    };
    if (codigoErro) return { falha: [422, codigoErro, mensagens[codigoErro]] };
    return { cupom };
  }

  const userOpcional = (req) => auth.lerToken((req.get('authorization') || '').split(' ')[1]);

  app.post('/api/cart/quote', (req, res) => {
    const { itens: entrada, cupom: codigo } = req.body || {};
    const { itens, falha } = prepararItens(entrada);
    if (falha) return erro(res, ...falha);
    const subtotal = itens.reduce((s, i) => s + i.preco * i.qtd, 0);
    const v = validarCupom(codigo, subtotal, userOpcional(req));
    if (v.falha) return erro(res, ...v.falha);
    res.json({ ...regras.calcularPedido(itens, v.cupom), cupom: v.cupom?.codigo || null });
  });

  app.post('/api/orders', exigirLogin, (req, res) => {
    const { itens: entrada, cupom: codigo } = req.body || {};
    const { itens, falha } = prepararItens(entrada);
    if (falha) return erro(res, ...falha);
    const subtotal = itens.reduce((s, i) => s + i.preco * i.qtd, 0);
    const v = validarCupom(codigo, subtotal, req.userId);
    if (v.falha) return erro(res, ...v.falha);
    const valores = regras.calcularPedido(itens, v.cupom);

    // Baixa de estoque atômica: o WHERE impede vender mais do que existe.
    const baixar = regras.bugAtivo('estoque')
      ? db.prepare('UPDATE products SET estoque = estoque - ? WHERE id = ?')
      : db.prepare('UPDATE products SET estoque = estoque - ? WHERE id = ? AND estoque >= ?');

    db.exec('BEGIN IMMEDIATE');
    try {
      for (const i of itens) {
        const args = regras.bugAtivo('estoque') ? [i.qtd, i.produto.id] : [i.qtd, i.produto.id, i.qtd];
        if (baixar.run(...args).changes !== 1) throw Object.assign(new Error('estoque'), { produtoId: i.produto.id });
      }
      const { lastInsertRowid: id } = db
        .prepare(
          `INSERT INTO orders (user_id, status, cupom, subtotal, desconto, frete, total)
           VALUES (?, 'CONFIRMADO', ?, ?, ?, ?, ?)`
        )
        .run(req.userId, v.cupom?.codigo || null, valores.subtotal, valores.desconto, valores.frete, valores.total);
      const ins = db.prepare('INSERT INTO order_items (order_id, product_id, qtd, preco_unit) VALUES (?,?,?,?)');
      for (const i of itens) ins.run(id, i.produto.id, i.qtd, i.preco);
      db.exec('COMMIT');
      res.status(201).json(lerPedido(Number(id)));
    } catch (e) {
      db.exec('ROLLBACK');
      if (e.message === 'estoque')
        return erro(res, 409, 'ESTOQUE_INSUFICIENTE', 'Estoque insuficiente.', { produtoId: e.produtoId });
      throw e;
    }
  });

  function lerPedido(id) {
    const pedido = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!pedido) return null;
    pedido.itens = db
      .prepare(
        `SELECT oi.product_id AS produtoId, p.nome, p.icone, oi.qtd, oi.preco_unit AS precoUnit
         FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.order_id = ?`
      )
      .all(id);
    return pedido;
  }

  app.get('/api/orders', exigirLogin, (req, res) => {
    const ids = db.prepare('SELECT id FROM orders WHERE user_id = ? ORDER BY id DESC').all(req.userId);
    res.json(ids.map((r) => lerPedido(r.id)));
  });

  // Pedido de outro usuário responde 404 (e não 403) para não revelar que ele existe.
  const pedidoDoUsuario = (req, res) => {
    const pedido = lerPedido(Number(req.params.id));
    if (!pedido || pedido.user_id !== req.userId) {
      erro(res, 404, 'PEDIDO_NAO_ENCONTRADO', 'Pedido não encontrado.');
      return null;
    }
    return pedido;
  };

  app.get('/api/orders/:id', exigirLogin, (req, res) => {
    const pedido = pedidoDoUsuario(req, res);
    if (pedido) res.json(pedido);
  });

  app.post('/api/orders/:id/cancel', exigirLogin, (req, res) => {
    const pedido = pedidoDoUsuario(req, res);
    if (!pedido) return;
    if (pedido.status === 'CANCELADO')
      return erro(res, 409, 'PEDIDO_JA_CANCELADO', 'Este pedido já foi cancelado.');
    db.exec('BEGIN IMMEDIATE');
    const devolver = db.prepare('UPDATE products SET estoque = estoque + ? WHERE id = ?');
    for (const i of pedido.itens) devolver.run(i.qtd, i.produtoId);
    db.prepare("UPDATE orders SET status = 'CANCELADO' WHERE id = ?").run(pedido.id);
    db.exec('COMMIT');
    res.json(lerPedido(pedido.id));
  });

  // ---------- Apoio aos testes ----------
  // Só existe quando TEST_RESET_TOKEN está definido, e exige o mesmo token no cabeçalho.
  app.post('/api/test/reset', (req, res) => {
    const token = process.env.TEST_RESET_TOKEN;
    if (!token || req.get('x-reset-token') !== token)
      return erro(res, 404, 'NAO_ENCONTRADO', 'Rota não encontrada.');
    banco.resetar(db);
    res.json({ status: 'resetado' });
  });

  app.use('/api', (req, res) => erro(res, 404, 'NAO_ENCONTRADO', 'Rota não encontrada.'));

  // JSON malformado → 400 em vez de 500.
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return erro(res, 400, 'JSON_INVALIDO', 'Corpo da requisição não é um JSON válido.');
    if (err.type === 'entity.too.large') return erro(res, 413, 'CORPO_GRANDE', 'Requisição muito grande.');
    console.error(err);
    erro(res, 500, 'ERRO_INTERNO', 'Erro inesperado.');
  });

  app.use(express.static(path.join(__dirname, '..', 'public')));
  return app;
}

module.exports = { criarApp };
