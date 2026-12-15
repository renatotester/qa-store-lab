// Seletor padrão do projeto: atributos data-cy, que não quebram quando o visual muda.
export const el = (nome, opcoes) => cy.get(`[data-cy="${nome}"]`, opcoes);

// Formata centavos igual à loja (Intl pt-BR), para comparar textos exatos.
export const real = (centavos) =>
  (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
