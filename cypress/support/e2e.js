import 'cypress-mochawesome-reporter/register';
import './comandos';

// Cada teste começa com o banco no estado inicial e o navegador sem carrinho/login.
beforeEach(() => {
  cy.resetarBanco();
});
