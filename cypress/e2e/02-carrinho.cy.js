import catalogo from '../support/paginas/CatalogoPage';
import carrinho from '../support/paginas/CarrinhoPage';
import { el, real } from '../support/paginas/base';

describe('Carrinho', () => {
  it('CT-10 · adicionar produtos atualiza o contador', () => {
    catalogo.visitar().adicionar('MOU-002').adicionar('CAB-006', 2);
    catalogo.contadorCarrinho().should('have.text', '3');
    el('aviso').should('contain.text', 'adicionado ao carrinho');
  });

  it('CT-11 · calcula subtotal, frete e total', () => {
    catalogo.visitar().adicionar('MOU-002', 2);
    carrinho.visitar().conferirResumo({ subtotal: real(17980), frete: real(1990), total: real(19970) });
  });

  it('CT-12 · LIMITE do frete grátis: R$ 150 paga, R$ 200 não paga', () => {
    cy.montarCarrinho([{ produtoId: 6, qtd: 3 }]);
    carrinho.visitar().conferirResumo({ subtotal: real(15000), frete: real(1990) });
    carrinho.alterarQuantidade('Cabo USB-C 2 m', 4);
    carrinho.conferirResumo({ subtotal: real(20000), frete: 'Grátis', total: real(20000) });
  });

  it('CT-13 · cupom válido aplica desconto', () => {
    cy.montarCarrinho([{ produtoId: 2, qtd: 2 }]);
    carrinho.visitar().aplicarCupom('qa10');
    carrinho.conferirResumo({ desconto: real(1798), total: real(17980 - 1798 + 1990) });
    el('resumo').should('contain.text', 'Desconto (QA10)');
  });

  // Tabela de decisão: cada cupom inválido tem a sua mensagem.
  const cuponsInvalidos = [
    ['EXPIRADO20', 'Este cupom expirou.'],
    ['DESATIVADO', 'Cupom inválido.'],
    ['NAOEXISTE', 'Cupom inválido.'],
    ['QA10', 'Este cupom exige compra mínima de R$ 100,00.'],
  ];
  cuponsInvalidos.forEach(([cupom, mensagem]) => {
    it(`CT-14 · cupom ${cupom} é recusado com a mensagem certa`, () => {
      cy.montarCarrinho([{ produtoId: 6, qtd: 1 }]);
      carrinho.visitar().aplicarCupom(cupom);
      el('erro-cupom').should('have.text', mensagem);
      el('desconto').should('contain.text', real(0));
    });
  });

  it('CT-15 · remover o único item deixa o carrinho vazio', () => {
    cy.montarCarrinho([{ produtoId: 2, qtd: 1 }]);
    carrinho.visitar().remover('Mouse sem fio');
    el('carrinho-vazio').should('be.visible');
    catalogo.contadorCarrinho().should('have.text', '0');
  });

  it('CT-16 · carrinho continua lá depois de recarregar a página', () => {
    catalogo.visitar().adicionar('HDS-003');
    cy.reload();
    catalogo.contadorCarrinho().should('have.text', '1');
  });

  it('CT-17 · não deixa passar de 10 unidades do mesmo produto', () => {
    catalogo.visitar().adicionar('CAB-006', 11);
    catalogo.contadorCarrinho().should('have.text', '10');
    el('aviso').should('have.text', 'Limite de 10 unidades por produto.');
  });

  it('CT-18 · quantidade inválida digitada bloqueia a finalização', () => {
    cy.montarCarrinho([{ produtoId: 2, qtd: 1 }]);
    carrinho.visitar().alterarQuantidade('Mouse sem fio', 0);
    el('erro-carrinho').should('contain.text', 'A quantidade deve ser de 1 a 10.');
    el('botao-finalizar').should('be.disabled');
  });
});
