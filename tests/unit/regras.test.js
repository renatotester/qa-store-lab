// Testes de unidade das regras de negócio (base da pirâmide: rápidos e isolados).
// Técnicas: análise de valor-limite e partição de equivalência.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const r = require('../../src/regras');

describe('Frete (grátis a partir de R$ 200,00)', () => {
  const casos = [
    // [subtotal em centavos, frete esperado, técnica]
    [0, 0, 'carrinho vazio não cobra frete'],
    [1, 1990, 'menor valor possível'],
    [19999, 1990, 'limite: 1 centavo abaixo'],
    [20000, 0, 'limite: exatamente R$ 200,00'],
    [20001, 0, 'limite: 1 centavo acima'],
    [100000, 0, 'valor alto'],
  ];
  for (const [subtotal, esperado, tecnica] of casos) {
    it(`${tecnica} (${subtotal} → ${esperado})`, () => {
      assert.equal(r.calcularFrete(subtotal), esperado);
    });
  }
});

describe('Cálculo do pedido', () => {
  it('soma itens, aplica desconto e frete', () => {
    const pedido = r.calcularPedido([{ preco: 8990, qtd: 2 }], { percentual: 10 });
    assert.deepEqual(pedido, { subtotal: 17980, desconto: 1798, frete: 1990, total: 18172 });
  });

  it('frete grátis é avaliado sobre o subtotal, antes do desconto', () => {
    const pedido = r.calcularPedido([{ preco: 20000, qtd: 1 }], { percentual: 15 });
    assert.equal(pedido.frete, 0);
    assert.equal(pedido.total, 17000);
  });

  it('arredonda o desconto para o centavo mais próximo', () => {
    // 15% de 3990 = 598,5 → 599
    assert.equal(r.calcularDesconto(3990, { percentual: 15 }), 599);
  });

  it('não usa ponto flutuante: 0,1 + 0,2 não vira 0,30000000000000004', () => {
    const pedido = r.calcularPedido([{ preco: 10, qtd: 1 }, { preco: 20, qtd: 1 }]);
    assert.equal(pedido.subtotal, 30);
    assert.ok(Number.isInteger(pedido.total));
  });
});

describe('Quantidade por item (1 a 10)', () => {
  for (const qtd of [1, 5, 10]) it(`aceita ${qtd}`, () => assert.equal(r.quantidadeValida(qtd), true));
  for (const qtd of [0, -1, 11, 2.5, '3', null, undefined, NaN])
    it(`rejeita ${String(qtd)}`, () => assert.equal(r.quantidadeValida(qtd), false));
});

describe('Validação de cupom', () => {
  const base = { ativo: 1, minimo: 10000, primeira_compra: 0, expira_em: '2099-01-01T00:00:00Z' };
  const ctx = { subtotal: 10000, pedidosAnteriores: 0, agora: new Date('2026-12-15T12:00:00Z') };

  it('cupom válido não gera erro', () => assert.equal(r.erroDoCupom(base, ctx), null));
  it('cupom inexistente', () => assert.equal(r.erroDoCupom(undefined, ctx), 'CUPOM_INVALIDO'));
  it('cupom desativado', () => assert.equal(r.erroDoCupom({ ...base, ativo: 0 }, ctx), 'CUPOM_INVALIDO'));
  it('cupom expirado', () =>
    assert.equal(r.erroDoCupom({ ...base, expira_em: '2020-01-01T00:00:00Z' }, ctx), 'CUPOM_EXPIRADO'));
  it('limite: subtotal exatamente no mínimo é aceito', () => assert.equal(r.erroDoCupom(base, ctx), null));
  it('limite: 1 centavo abaixo do mínimo', () =>
    assert.equal(r.erroDoCupom(base, { ...ctx, subtotal: 9999 }), 'CUPOM_MINIMO'));
  it('cupom de primeira compra recusado para quem já comprou', () =>
    assert.equal(r.erroDoCupom({ ...base, primeira_compra: 1 }, { ...ctx, pedidosAnteriores: 1 }), 'CUPOM_PRIMEIRA_COMPRA'));
  it('cupom sem data de validade não expira', () =>
    assert.equal(r.erroDoCupom({ ...base, expira_em: null }, ctx), null));
});
