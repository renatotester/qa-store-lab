import { el } from './base';

class LoginPage {
  visitar() {
    cy.visit('/#/login');
    return this;
  }
  entrar(email, senha) {
    if (email) el('login-email').type(email);
    if (senha) el('login-senha').type(senha, { log: false });
    el('login-enviar').click();
    return this;
  }
  cadastrar({ nome, email, senha }) {
    if (nome) el('cadastro-nome').type(nome);
    if (email) el('cadastro-email').type(email);
    if (senha) el('cadastro-senha').type(senha, { log: false });
    el('cadastro-enviar').click();
    return this;
  }
}

export default new LoginPage();
