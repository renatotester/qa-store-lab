import { el } from './base';

class CarrinhoPage {
  visitar() {
    cy.visit('/#/carrinho');
    return this;
  }
  item(nome) {
    return el('item-carrinho').contains('[data-cy="item-nome"]', nome).parents('[data-cy="item-carrinho"]');
  }
  alterarQuantidade(nome, qtd) {
    this.item(nome).find('[data-cy="item-qtd"]').clear().type(`${qtd}`).blur();
    return this;
  }
  remover(nome) {
    this.item(nome).find('[data-cy="item-remover"]').click();
    return this;
  }
  aplicarCupom(codigo) {
    el('campo-cupom').clear().type(codigo);
    el('botao-aplicar-cupom').click();
    return this;
  }
  finalizar() {
    el('botao-finalizar').click();
    return this;
  }
  // Confere o resumo de valores exibido (textos já formatados em R$).
  conferirResumo({ subtotal, desconto, frete, total }) {
    if (subtotal) el('subtotal').should('have.text', subtotal);
    if (desconto) el('desconto').should('contain.text', desconto);
    if (frete) el('frete').should('have.text', frete);
    if (total) el('total').should('have.text', total);
    return this;
  }
}

export default new CarrinhoPage();
