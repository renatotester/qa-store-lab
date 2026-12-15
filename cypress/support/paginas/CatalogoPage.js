import { el } from './base';

class CatalogoPage {
  visitar(query = '') {
    cy.visit(`/#/${query}`);
    return this;
  }
  buscar(texto) {
    el('campo-busca').clear().type(texto);
    el('botao-buscar').click();
    return this;
  }
  filtrarCategoria(nome) {
    el('filtro-categoria').select(nome);
    el('botao-buscar').click();
    return this;
  }
  produtos() {
    return el('produto');
  }
  produto(sku) {
    return cy.get(`[data-cy="produto"][data-sku="${sku}"]`);
  }
  adicionar(sku, vezes = 1) {
    for (let i = 0; i < vezes; i++) this.produto(sku).find('[data-cy="botao-adicionar"]').click();
    return this;
  }
  contadorCarrinho() {
    return el('contador-carrinho');
  }
}

export default new CatalogoPage();
