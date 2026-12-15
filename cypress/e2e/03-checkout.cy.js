import carrinho from '../support/paginas/CarrinhoPage';
import login from '../support/paginas/LoginPage';
import { el, real } from '../support/paginas/base';

describe('Checkout', () => {
  it('CT-19 · sem login, pede para entrar e volta ao carrinho', () => {
    cy.montarCarrinho([{ produtoId: 2, qtd: 1 }]);
    carrinho.visitar().finalizar();
    cy.location('hash').should('eq', '#/login?volta=carrinho');
    login.entrar('ana@qastore.dev', 'Senha@123');
    cy.location('hash').should('eq', '#/carrinho');
    el('item-carrinho').should('have.length', 1);
  });

  it('CT-20 · compra completa com cupom, conferida na tela E no banco (SQL)', () => {
    cy.entrarComo('ana');
    cy.estoqueDe('MOU-002').should('eq', 40);
    cy.montarCarrinho([{ produtoId: 2, qtd: 2 }, { produtoId: 6, qtd: 1 }]);
    carrinho.visitar().aplicarCupom('BEMVINDO15');
    cy.intercept('POST', '/api/orders').as('pedido');
    carrinho.finalizar();

    cy.wait('@pedido').its('response.statusCode').should('eq', 201);
    el('pedido-confirmado').should('contain.text', 'confirmado');
    el('total').should('have.text', real(19533));
    el('frete').should('have.text', 'Grátis');
    el('contador-carrinho').should('have.text', '0');

    // Validação no banco: o pedido gravado bate com a tela e o estoque baixou.
    cy.get('@pedido').its('response.body.id').then((id) => {
      cy.sql('SELECT status, cupom, total FROM orders WHERE id = ?', id)
        .should('deep.equal', [{ status: 'CONFIRMADO', cupom: 'BEMVINDO15', total: 19533 }]);
      cy.sql('SELECT product_id, qtd FROM order_items WHERE order_id = ? ORDER BY product_id', id)
        .should('deep.equal', [{ product_id: 2, qtd: 2 }, { product_id: 6, qtd: 1 }]);
    });
    cy.estoqueDe('MOU-002').should('eq', 38);
  });

  it('CT-21 · outro cliente compra o último item antes: mostra erro e não cria pedido', () => {
    cy.entrarComo('ana');
    cy.montarCarrinho([{ produtoId: 11, qtd: 5 }]);
    carrinho.visitar();
    el('total').should('be.visible');

    // Enquanto a Ana olha o carrinho, o Bruno compra todo o estoque pela API.
    cy.fixture('usuarios').then(({ bruno }) => {
      cy.request('POST', '/api/auth/login', { email: bruno.email, senha: bruno.senha }).then(({ body }) => {
        cy.request({
          method: 'POST',
          url: '/api/orders',
          headers: { Authorization: `Bearer ${body.token}` },
          body: { itens: [{ produtoId: 11, qtd: 5 }] },
        });
      });
    });

    carrinho.finalizar();
    el('aviso').should('contain.text', 'Só há 0 unidade(s)');
    cy.sql("SELECT COUNT(*) AS n FROM orders o JOIN users u ON u.id = o.user_id WHERE u.email = 'ana@qastore.dev'")
      .its('0.n').should('eq', 0);
    cy.estoqueDe('MIC-011').should('eq', 0);
  });

  it('CT-22 · botão de finalizar fica desabilitado durante o envio (evita pedido duplicado)', () => {
    cy.entrarComo('ana');
    cy.montarCarrinho([{ produtoId: 2, qtd: 1 }]);
    cy.intercept('POST', '/api/orders', (req) => req.on('response', (res) => res.setDelay(1500))).as('pedido');
    carrinho.visitar();
    el('total').should('be.visible');
    carrinho.finalizar();
    el('botao-finalizar').should('be.disabled').and('have.text', 'Processando…');
    cy.wait('@pedido');
    cy.sql('SELECT COUNT(*) AS n FROM orders').its('0.n').should('eq', 1);
  });
});
