// QA Store: front-end sem framework. Rotas por hash (#/...), carrinho no localStorage.
'use strict';

const $ = (sel, raiz = document) => raiz.querySelector(sel);
const main = $('#conteudo');
const real = (centavos) =>
  (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------- Estado ----------
const estado = {
  get token() { return localStorage.getItem('qastore.token'); },
  set token(v) { v ? localStorage.setItem('qastore.token', v) : localStorage.removeItem('qastore.token'); },
  get usuario() { return JSON.parse(localStorage.getItem('qastore.usuario') || 'null'); },
  set usuario(v) { v ? localStorage.setItem('qastore.usuario', JSON.stringify(v)) : localStorage.removeItem('qastore.usuario'); },
  get carrinho() { return JSON.parse(localStorage.getItem('qastore.carrinho') || '[]'); },
  set carrinho(v) { localStorage.setItem('qastore.carrinho', JSON.stringify(v)); atualizarTopo(); },
  get cupom() { return sessionStorage.getItem('qastore.cupom') || ''; },
  set cupom(v) { v ? sessionStorage.setItem('qastore.cupom', v) : sessionStorage.removeItem('qastore.cupom'); },
};

async function api(caminho, { metodo = 'GET', corpo } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (estado.token) headers.Authorization = `Bearer ${estado.token}`;
  const resp = await fetch(caminho, { method: metodo, headers, body: corpo ? JSON.stringify(corpo) : undefined });
  const dados = await resp.json().catch(() => ({}));
  if (resp.status === 401 && estado.token) sair(false);
  if (!resp.ok) throw Object.assign(new Error(dados.erro?.mensagem || 'Erro inesperado.'), { status: resp.status, dados });
  return dados;
}

function avisar(texto, tipo = 'ok') {
  const el = $('#aviso');
  el.textContent = texto;
  el.className = `aviso visivel ${tipo}`;
  clearTimeout(avisar.t);
  avisar.t = setTimeout(() => (el.className = 'aviso'), 3500);
}

function atualizarTopo() {
  const qtd = estado.carrinho.reduce((s, i) => s + i.qtd, 0);
  $('[data-cy="contador-carrinho"]').textContent = qtd;
  const u = estado.usuario;
  $('#area-usuario').innerHTML = u
    ? `<span data-cy="usuario-logado">Olá, ${esc(u.nome.split(' ')[0])}</span> <button class="link" data-cy="botao-sair" type="button">Sair</button>`
    : `<a href="#/login" data-cy="nav-login">Entrar</a>`;
  const sairBtn = $('[data-cy="botao-sair"]');
  if (sairBtn) sairBtn.onclick = () => sair(true);
}

function sair(avisarUsuario) {
  estado.token = null;
  estado.usuario = null;
  atualizarTopo();
  if (avisarUsuario) { avisar('Você saiu da conta.'); location.hash = '#/'; }
}

function adicionarAoCarrinho(produto, qtd = 1) {
  const carrinho = estado.carrinho;
  const item = carrinho.find((i) => i.produtoId === produto.id);
  const nova = (item?.qtd || 0) + qtd;
  if (nova > 10) return avisar('Limite de 10 unidades por produto.', 'erro');
  if (nova > produto.estoque) return avisar(`Só há ${produto.estoque} unidade(s) em estoque.`, 'erro');
  if (item) item.qtd = nova; else carrinho.push({ produtoId: produto.id, qtd });
  estado.carrinho = carrinho;
  avisar(`${produto.nome} adicionado ao carrinho.`);
}

// ---------- Telas ----------
async function telaCatalogo() {
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  const busca = params.get('busca') || '';
  const categoria = params.get('categoria') || '';
  const [produtos, categorias] = await Promise.all([
    api(`/api/products?busca=${encodeURIComponent(busca)}&categoria=${encodeURIComponent(categoria)}`),
    api('/api/categories'),
  ]);
  main.innerHTML = `
    <h1>Catálogo</h1>
    <form class="filtros" data-cy="form-busca" role="search">
      <label>Buscar <input type="search" name="busca" value="${esc(busca)}" data-cy="campo-busca" placeholder="Ex.: mouse"></label>
      <label>Categoria
        <select name="categoria" data-cy="filtro-categoria">
          <option value="">Todas</option>
          ${categorias.map((c) => `<option ${c === categoria ? 'selected' : ''}>${esc(c)}</option>`).join('')}
        </select>
      </label>
      <button type="submit" data-cy="botao-buscar">Buscar</button>
    </form>
    <p class="contagem" data-cy="resultado-contagem">${produtos.length} produto(s)</p>
    ${produtos.length === 0 ? '<p data-cy="sem-resultados" class="vazio">Nenhum produto encontrado.</p>' : ''}
    <ul class="grade" data-cy="lista-produtos">
      ${produtos.map((p) => `
        <li class="cartao" data-cy="produto" data-sku="${esc(p.sku)}">
          <a href="#/produto/${p.id}" class="cartao-link" data-cy="link-produto">
            <span class="icone" aria-hidden="true">${p.icone}</span>
            <span class="nome" data-cy="produto-nome">${esc(p.nome)}</span>
          </a>
          <span class="preco" data-cy="produto-preco">${real(p.preco)}</span>
          ${p.estoque > 0
            ? `<button type="button" data-cy="botao-adicionar" data-id="${p.id}">Adicionar</button>`
            : `<span class="esgotado" data-cy="produto-esgotado">Esgotado</span>`}
        </li>`).join('')}
    </ul>`;
  $('[data-cy="form-busca"]').onsubmit = (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    location.hash = `#/?busca=${encodeURIComponent(f.get('busca'))}&categoria=${encodeURIComponent(f.get('categoria'))}`;
  };
  main.querySelectorAll('[data-cy="botao-adicionar"]').forEach((b) => {
    b.onclick = () => adicionarAoCarrinho(produtos.find((p) => p.id === Number(b.dataset.id)));
  });
}

async function telaProduto(id) {
  const p = await api(`/api/products/${id}`);
  main.innerHTML = `
    <a href="#/" class="voltar">← Voltar ao catálogo</a>
    <article class="detalhe" data-cy="detalhe-produto">
      <span class="icone grande" aria-hidden="true">${p.icone}</span>
      <div>
        <h1 data-cy="detalhe-nome">${esc(p.nome)}</h1>
        <p>${esc(p.descricao)}</p>
        <p class="preco grande" data-cy="detalhe-preco">${real(p.preco)}</p>
        <p data-cy="detalhe-estoque">${p.estoque > 0 ? `${p.estoque} em estoque` : 'Esgotado'}</p>
        <p class="sku">SKU ${esc(p.sku)} · ${esc(p.categoria)}</p>
        ${p.estoque > 0 ? `
        <label>Quantidade <input type="number" min="1" max="10" value="1" data-cy="detalhe-qtd"></label>
        <button type="button" data-cy="botao-adicionar">Adicionar ao carrinho</button>` : ''}
      </div>
    </article>`;
  const btn = $('[data-cy="botao-adicionar"]');
  if (btn) btn.onclick = () => adicionarAoCarrinho(p, Number($('[data-cy="detalhe-qtd"]').value));
}

async function telaCarrinho() {
  const carrinho = estado.carrinho;
  if (carrinho.length === 0) {
    main.innerHTML = `<h1>Carrinho</h1><p class="vazio" data-cy="carrinho-vazio">Seu carrinho está vazio. <a href="#/">Ver produtos</a></p>`;
    return;
  }
  const produtos = await Promise.all(carrinho.map((i) => api(`/api/products/${i.produtoId}`)));
  main.innerHTML = `
    <h1>Carrinho</h1>
    <ul class="itens" data-cy="itens-carrinho">
      ${carrinho.map((item, n) => {
        const p = produtos[n];
        return `
        <li class="item" data-cy="item-carrinho" data-id="${p.id}">
          <span class="icone" aria-hidden="true">${p.icone}</span>
          <span class="nome" data-cy="item-nome">${esc(p.nome)}</span>
          <label class="qtd">Qtd <input type="number" min="1" max="10" value="${item.qtd}" data-cy="item-qtd"></label>
          <span data-cy="item-total">${real(p.preco * item.qtd)}</span>
          <button type="button" class="link" data-cy="item-remover" aria-label="Remover ${esc(p.nome)}">Remover</button>
        </li>`;
      }).join('')}
    </ul>
    <form class="cupom" data-cy="form-cupom">
      <label>Cupom de desconto <input name="cupom" value="${esc(estado.cupom)}" data-cy="campo-cupom" autocomplete="off"></label>
      <button type="submit" data-cy="botao-aplicar-cupom">Aplicar</button>
      ${estado.cupom ? '<button type="button" class="link" data-cy="botao-remover-cupom">Remover cupom</button>' : ''}
    </form>
    <p class="erro-campo" data-cy="erro-cupom" role="alert"></p>
    <dl class="totais" data-cy="resumo"></dl>
    <button type="button" class="primario" data-cy="botao-finalizar">Finalizar compra</button>`;

  main.querySelectorAll('[data-cy="item-carrinho"]').forEach((li) => {
    const id = Number(li.dataset.id);
    $('[data-cy="item-qtd"]', li).onchange = (e) => {
      const qtd = Number(e.target.value);
      estado.carrinho = estado.carrinho.map((i) => (i.produtoId === id ? { ...i, qtd } : i));
      telaCarrinho();
    };
    $('[data-cy="item-remover"]', li).onclick = () => {
      estado.carrinho = estado.carrinho.filter((i) => i.produtoId !== id);
      telaCarrinho();
    };
  });
  $('[data-cy="form-cupom"]').onsubmit = (e) => {
    e.preventDefault();
    estado.cupom = new FormData(e.target).get('cupom').trim().toUpperCase();
    telaCarrinho();
  };
  const remover = $('[data-cy="botao-remover-cupom"]');
  if (remover) remover.onclick = () => { estado.cupom = ''; telaCarrinho(); };
  $('[data-cy="botao-finalizar"]').onclick = finalizar;
  await mostrarTotais();
}

async function mostrarTotais() {
  const resumo = $('[data-cy="resumo"]');
  const erroCupom = $('[data-cy="erro-cupom"]');
  const btn = $('[data-cy="botao-finalizar"]');
  try {
    const q = await api('/api/cart/quote', { metodo: 'POST', corpo: { itens: estado.carrinho, cupom: estado.cupom || undefined } });
    resumo.innerHTML = `
      <dt>Subtotal</dt><dd data-cy="subtotal">${real(q.subtotal)}</dd>
      <dt>Desconto${q.cupom ? ` (${esc(q.cupom)})` : ''}</dt><dd data-cy="desconto">− ${real(q.desconto)}</dd>
      <dt>Frete</dt><dd data-cy="frete">${q.frete === 0 ? 'Grátis' : real(q.frete)}</dd>
      <dt class="total">Total</dt><dd class="total" data-cy="total">${real(q.total)}</dd>`;
    btn.disabled = false;
  } catch (e) {
    const codigo = e.dados?.erro?.codigo || '';
    if (codigo.startsWith('CUPOM_')) {
      erroCupom.textContent = e.message;
      estado.cupom = '';
      return mostrarTotais();
    }
    resumo.innerHTML = `<p class="erro-campo" data-cy="erro-carrinho" role="alert">${esc(e.message)}</p>`;
    btn.disabled = true;
  }
}

async function finalizar() {
  if (!estado.token) {
    avisar('Entre na sua conta para finalizar.', 'erro');
    location.hash = '#/login?volta=carrinho';
    return;
  }
  const btn = $('[data-cy="botao-finalizar"]');
  btn.disabled = true;
  btn.textContent = 'Processando…';
  try {
    const pedido = await api('/api/orders', { metodo: 'POST', corpo: { itens: estado.carrinho, cupom: estado.cupom || undefined } });
    estado.carrinho = [];
    estado.cupom = '';
    location.hash = `#/pedido/${pedido.id}?novo=1`;
  } catch (e) {
    avisar(e.message, 'erro');
    btn.disabled = false;
    btn.textContent = 'Finalizar compra';
  }
}

function telaLogin() {
  const volta = new URLSearchParams(location.hash.split('?')[1] || '').get('volta');
  main.innerHTML = `
    <div class="duas-colunas">
      <form class="caixa" data-cy="form-login" novalidate>
        <h1>Entrar</h1>
        <label>E-mail <input type="email" name="email" autocomplete="username" required data-cy="login-email"></label>
        <label>Senha <input type="password" name="senha" autocomplete="current-password" required data-cy="login-senha"></label>
        <p class="erro-campo" role="alert" data-cy="login-erro"></p>
        <button type="submit" class="primario" data-cy="login-enviar">Entrar</button>
      </form>
      <form class="caixa" data-cy="form-cadastro" novalidate>
        <h2>Criar conta</h2>
        <label>Nome <input name="nome" autocomplete="name" required data-cy="cadastro-nome"></label>
        <p class="erro-campo" data-cy="cadastro-erro-nome"></p>
        <label>E-mail <input type="email" name="email" autocomplete="email" required data-cy="cadastro-email"></label>
        <p class="erro-campo" data-cy="cadastro-erro-email"></p>
        <label>Senha <input type="password" name="senha" autocomplete="new-password" required data-cy="cadastro-senha"></label>
        <p class="dica">8+ caracteres, com maiúscula, minúscula, número e símbolo.</p>
        <p class="erro-campo" data-cy="cadastro-erro-senha"></p>
        <p class="erro-campo" role="alert" data-cy="cadastro-erro"></p>
        <button type="submit" data-cy="cadastro-enviar">Criar conta</button>
      </form>
    </div>`;

  const entrar = (r) => {
    estado.token = r.token;
    estado.usuario = r.usuario;
    atualizarTopo();
    avisar(`Bem-vindo(a), ${r.usuario.nome.split(' ')[0]}!`);
    location.hash = volta === 'carrinho' ? '#/carrinho' : '#/';
  };

  $('[data-cy="form-login"]').onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    try { entrar(await api('/api/auth/login', { metodo: 'POST', corpo: f })); }
    catch (err) { $('[data-cy="login-erro"]').textContent = err.message; }
  };
  $('[data-cy="form-cadastro"]').onsubmit = async (e) => {
    e.preventDefault();
    main.querySelectorAll('[data-cy^="cadastro-erro"]').forEach((p) => (p.textContent = ''));
    const f = Object.fromEntries(new FormData(e.target));
    try { entrar(await api('/api/auth/register', { metodo: 'POST', corpo: f })); }
    catch (err) {
      const campos = err.dados?.erro?.campos || {};
      for (const [campo, msg] of Object.entries(campos)) $(`[data-cy="cadastro-erro-${campo}"]`).textContent = msg;
      $('[data-cy="cadastro-erro"]').textContent = err.message;
    }
  };
}

const statusTexto = { CONFIRMADO: 'Confirmado', CANCELADO: 'Cancelado' };

async function telaPedidos() {
  if (!estado.token) { location.hash = '#/login'; return; }
  const pedidos = await api('/api/orders');
  main.innerHTML = `
    <h1>Meus pedidos</h1>
    ${pedidos.length === 0 ? '<p class="vazio" data-cy="sem-pedidos">Você ainda não fez pedidos.</p>' : ''}
    <ul class="itens" data-cy="lista-pedidos">
      ${pedidos.map((p) => `
        <li class="item" data-cy="pedido" data-id="${p.id}">
          <a href="#/pedido/${p.id}" data-cy="pedido-link">Pedido #${p.id}</a>
          <span>${p.itens.length} produto(s)</span>
          <span data-cy="pedido-total">${real(p.total)}</span>
          <span class="selo ${p.status.toLowerCase()}" data-cy="pedido-status">${statusTexto[p.status]}</span>
        </li>`).join('')}
    </ul>`;
}

async function telaPedido(id) {
  if (!estado.token) { location.hash = '#/login'; return; }
  const novo = location.hash.includes('novo=1');
  const p = await api(`/api/orders/${id}`);
  main.innerHTML = `
    ${novo ? `<p class="sucesso" data-cy="pedido-confirmado" role="status">Pedido #${p.id} confirmado! Obrigado pela compra.</p>` : ''}
    <h1>Pedido #${p.id}</h1>
    <p>Status: <span class="selo ${p.status.toLowerCase()}" data-cy="pedido-status">${statusTexto[p.status]}</span></p>
    <ul class="itens" data-cy="pedido-itens">
      ${p.itens.map((i) => `<li class="item"><span class="icone" aria-hidden="true">${i.icone}</span><span>${esc(i.nome)}</span><span>${i.qtd} × ${real(i.precoUnit)}</span></li>`).join('')}
    </ul>
    <dl class="totais">
      <dt>Subtotal</dt><dd data-cy="subtotal">${real(p.subtotal)}</dd>
      <dt>Desconto${p.cupom ? ` (${esc(p.cupom)})` : ''}</dt><dd data-cy="desconto">− ${real(p.desconto)}</dd>
      <dt>Frete</dt><dd data-cy="frete">${p.frete === 0 ? 'Grátis' : real(p.frete)}</dd>
      <dt class="total">Total</dt><dd class="total" data-cy="total">${real(p.total)}</dd>
    </dl>
    ${p.status === 'CONFIRMADO' ? '<button type="button" data-cy="botao-cancelar">Cancelar pedido</button>' : ''}
    <p><a href="#/pedidos">Ver todos os pedidos</a></p>`;
  const cancelar = $('[data-cy="botao-cancelar"]');
  if (cancelar) cancelar.onclick = async () => {
    if (!confirm(`Cancelar o pedido #${p.id}?`)) return;
    await api(`/api/orders/${p.id}/cancel`, { metodo: 'POST' });
    avisar('Pedido cancelado e estoque devolvido.');
    // BUG-03: trocar para o mesmo hash não dispara "hashchange"; redesenha a tela direto.
    history.replaceState(null, '', `#/pedido/${p.id}`);
    await telaPedido(p.id);
  };
}

// ---------- Roteador ----------
async function rotear() {
  const rota = location.hash.replace(/^#/, '').split('?')[0] || '/';
  const [, tela, id] = rota.split('/');
  try {
    if (!tela) await telaCatalogo();
    else if (tela === 'produto') await telaProduto(id);
    else if (tela === 'carrinho') await telaCarrinho();
    else if (tela === 'login') telaLogin();
    else if (tela === 'pedidos') await telaPedidos();
    else if (tela === 'pedido') await telaPedido(id);
    else main.innerHTML = '<h1>Página não encontrada</h1><p><a href="#/">Voltar ao catálogo</a></p>';
  } catch (e) {
    main.innerHTML = `<h1>Ops</h1><p data-cy="erro-pagina" role="alert">${esc(e.message)}</p><p><a href="#/">Voltar ao catálogo</a></p>`;
  }
  document.title = `${$('h1', main)?.textContent || 'QA Store'} · QA Store`;
}

window.addEventListener('hashchange', rotear);
atualizarTopo();
rotear();
