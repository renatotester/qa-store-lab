import catalogo from '../support/paginas/CatalogoPage';
import { el, real } from '../support/paginas/base';

describe('Catálogo', () => {
  it('CT-01 · lista os 12 produtos com nome e preço', () => {
    catalogo.visitar();
    catalogo.produtos().should('have.length', 12);
    el('resultado-contagem').should('have.text', '12 produto(s)');
    catalogo.produto('MOU-002').within(() => {
      el('produto-nome').should('have.text', 'Mouse sem fio');
      el('produto-preco').should('have.text', real(8990));
    });
  });

  it('CT-02 · busca sem diferenciar maiúsculas', () => {
    catalogo.visitar().buscar('MOUSE');
    catalogo.produtos().should('have.length', 2).each(($p) => {
      expect($p.find('[data-cy="produto-nome"]').text().toLowerCase()).to.include('mouse');
    });
    cy.url().should('include', 'busca=MOUSE');
  });

  it('CT-03 · busca sem resultado mostra mensagem', () => {
    catalogo.visitar().buscar('geladeira');
    el('sem-resultados').should('be.visible').and('have.text', 'Nenhum produto encontrado.');
    catalogo.produtos().should('not.exist');
  });

  it('CT-04 · filtra por categoria', () => {
    catalogo.visitar().filtrarCategoria('Áudio');
    catalogo.produtos().should('have.length', 3);
  });

  it('CT-05 · produto esgotado não pode ser adicionado', () => {
    catalogo.visitar();
    catalogo.produto('HUB-012').within(() => {
      el('produto-esgotado').should('have.text', 'Esgotado');
      el('botao-adicionar').should('not.exist');
    });
  });

  it('CT-06 · abre o detalhe do produto', () => {
    catalogo.visitar();
    catalogo.produto('SSD-009').find('[data-cy="link-produto"]').click();
    el('detalhe-nome').should('have.text', 'SSD 1 TB NVMe');
    el('detalhe-estoque').should('have.text', '10 em estoque');
    cy.title().should('eq', 'SSD 1 TB NVMe · QA Store');
  });

  it('CT-07 · mostra erro amigável quando a API cai (rede simulada com cy.intercept)', () => {
    cy.intercept('GET', '/api/products*', { statusCode: 500, body: { erro: { codigo: 'ERRO_INTERNO', mensagem: 'Erro inesperado.' } } }).as('produtos');
    catalogo.visitar();
    cy.wait('@produtos');
    el('erro-pagina').should('have.text', 'Erro inesperado.');
  });

  it('CT-08 · mostra o catálogo mesmo com a API lenta (3 s de atraso)', () => {
    cy.intercept('GET', '/api/products*', (req) => req.on('response', (res) => res.setDelay(3000))).as('lenta');
    catalogo.visitar();
    cy.wait('@lenta');
    catalogo.produtos().should('have.length', 12);
  });

  context('No celular (iPhone X)', () => {
    beforeEach(() => cy.viewport('iphone-x'));

    it('CT-09 · cartões ocupam a largura e não há rolagem horizontal', () => {
      catalogo.visitar();
      catalogo.produtos().should('have.length', 12);
      cy.document().then((doc) => {
        expect(doc.documentElement.scrollWidth, 'sem rolagem horizontal').to.be.lte(doc.documentElement.clientWidth);
      });
    });
  });
});
