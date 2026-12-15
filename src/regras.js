// Regras de negócio da QA Store, isoladas para serem testadas em unidade.
// Todos os valores em centavos (inteiros) para evitar erro de ponto flutuante.

const FRETE_CENTAVOS = 1990;
const FRETE_GRATIS_A_PARTIR = 20000; // R$ 200,00
const QTD_MIN = 1;
const QTD_MAX = 10;

// "Modo bug": defeitos injetados de propósito para provar que a suíte de testes
// os detecta. Ativado só pela variável de ambiente BUGS (ex.: BUGS=frete,estoque).
const BUGS = new Set(
  (process.env.BUGS || '').split(',').map((b) => b.trim()).filter(Boolean)
);
const bugAtivo = (nome) => BUGS.has(nome);

function calcularFrete(subtotal) {
  if (subtotal <= 0) return 0;
  // Regra: frete grátis a partir de R$ 200,00 (inclusive).
  const gratis = bugAtivo('frete')
    ? subtotal > FRETE_GRATIS_A_PARTIR
    : subtotal >= FRETE_GRATIS_A_PARTIR;
  return gratis ? 0 : FRETE_CENTAVOS;
}

function calcularDesconto(subtotal, cupom) {
  if (!cupom) return 0;
  return Math.round((subtotal * cupom.percentual) / 100);
}

/**
 * @param {{preco:number, qtd:number}[]} itens
 * @param {{percentual:number}|null} cupom
 */
function calcularPedido(itens, cupom = null) {
  const subtotal = itens.reduce((soma, i) => soma + i.preco * i.qtd, 0);
  const desconto = calcularDesconto(subtotal, cupom);
  const frete = calcularFrete(subtotal);
  return { subtotal, desconto, frete, total: subtotal - desconto + frete };
}

function quantidadeValida(qtd) {
  return Number.isInteger(qtd) && qtd >= QTD_MIN && qtd <= QTD_MAX;
}

/**
 * Valida um cupom já lido do banco. Devolve o código do erro ou null.
 * @param {object|undefined} cupom linha da tabela coupons
 * @param {{subtotal:number, pedidosAnteriores:number, agora?:Date}} ctx
 */
function erroDoCupom(cupom, { subtotal, pedidosAnteriores, agora = new Date() }) {
  if (!cupom || !cupom.ativo) return 'CUPOM_INVALIDO';
  if (!bugAtivo('cupom') && cupom.expira_em && new Date(cupom.expira_em) < agora) {
    return 'CUPOM_EXPIRADO';
  }
  if (subtotal < cupom.minimo) return 'CUPOM_MINIMO';
  if (cupom.primeira_compra && pedidosAnteriores > 0) return 'CUPOM_PRIMEIRA_COMPRA';
  return null;
}

module.exports = {
  FRETE_CENTAVOS,
  FRETE_GRATIS_A_PARTIR,
  QTD_MIN,
  QTD_MAX,
  bugAtivo,
  calcularFrete,
  calcularDesconto,
  calcularPedido,
  quantidadeValida,
  erroDoCupom,
};
