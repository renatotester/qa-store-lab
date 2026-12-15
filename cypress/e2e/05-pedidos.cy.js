import { el, real } from '../support/paginas/base';

// Cria um pedido pela API (pré-condição rápida) e devolve o id.
const criarPedido = (itens) =>
  cy.window().then((w) =>
    cy.request({
      method: 'POST',
      url: '/api/orders',
      headers: { Authorization: `Bearer ${w.localStorage.getItem('qastore.token')}` },
      body: { itens },
    }).its('body.id')
  );

describe('Meus pedidos', () => {
  beforeEach(() => {
    cy.entrarComo('ana');
    cy.visit('/');
  });

  it('CT-30 · lista vazia para quem ainda não comprou', () => {
    cy.visit('/#/pedidos');
    el('sem-pedidos').should('be.visible');
  });

  it('CT-31 · lista os pedidos do mais novo para o mais antigo', () => {
    criarPedido([{ produtoId: 2, qtd: 1 }]);
    criarPedido([{ produtoId: 4, qtd: 1 }]);
    cy.visit('/#/pedidos');
    el('pedido').should('have.length', 2);
    el('pedido').first().find('[data-cy="pedido-total"]').should('have.text', real(89900));
  });

  it('CT-32 · cancelar pedido devolve o estoque (tela + banco)', () => {
    criarPedido([{ produtoId: 9, qtd: 3 }]).then((id) => {
      cy.estoqueDe('SSD-009').should('eq', 7);
      cy.visit(`/#/pedido/${id}`);
      cy.on('window:confirm', (texto) => {
        expect(texto).to.eq(`Cancelar o pedido #${id}?`);
        return true;
      });
      el('botao-cancelar').click();
      el('pedido-status').should('have.text', 'Cancelado');
      el('botao-cancelar').should('not.exist');
      cy.estoqueDe('SSD-009').should('eq', 10);
    });
  });

  it('CT-33 · desistir do cancelamento mantém o pedido', () => {
    criarPedido([{ produtoId: 9, qtd: 1 }]).then((id) => {
      cy.visit(`/#/pedido/${id}`);
      cy.on('window:confirm', () => false);
      el('botao-cancelar').click();
      el('pedido-status').should('have.text', 'Confirmado');
      cy.sql('SELECT status FROM orders WHERE id = ?', id).its('0.status').should('eq', 'CONFIRMADO');
    });
  });

  it('CT-34 · cliente não vê pedido de outra pessoa pela URL', () => {
    criarPedido([{ produtoId: 2, qtd: 1 }]).then((id) => {
      cy.entrarComo('bruno');
      cy.visit(`/#/pedido/${id}`);
      el('erro-pagina').should('have.text', 'Pedido não encontrado.');
    });
  });
});
