import login from '../support/paginas/LoginPage';
import { el } from '../support/paginas/base';

describe('Autenticação', () => {
  beforeEach(() => {
    login.visitar();
  });

  it('CT-23 · login com sucesso mostra o nome do cliente', () => {
    login.entrar('ana@qastore.dev', 'Senha@123');
    el('usuario-logado').should('have.text', 'Olá, Ana');
    el('aviso').should('have.text', 'Bem-vindo(a), Ana!');
  });

  it('CT-24 · senha errada mostra mensagem e não loga', () => {
    login.entrar('ana@qastore.dev', 'Errada@1');
    el('login-erro').should('have.text', 'E-mail ou senha incorretos.');
    el('nav-login').should('be.visible');
    cy.window().its('localStorage').invoke('getItem', 'qastore.token').should('be.null');
  });

  it('CT-25 · sair da conta limpa a sessão', () => {
    login.entrar('ana@qastore.dev', 'Senha@123');
    el('botao-sair').click();
    el('nav-login').should('be.visible');
    cy.window().its('localStorage').invoke('getItem', 'qastore.token').should('be.null');
  });

  it('CT-26 · cadastro mostra erro em cada campo inválido', () => {
    login.cadastrar({ nome: 'A', email: 'sem-arroba', senha: 'fraca' });
    el('cadastro-erro-nome').should('have.text', 'Informe seu nome.');
    el('cadastro-erro-email').should('have.text', 'E-mail inválido.');
    el('cadastro-erro-senha').should('contain.text', '8+ caracteres');
  });

  it('CT-27 · cadastro com e-mail já usado', () => {
    login.cadastrar({ nome: 'Outra Ana', email: 'ana@qastore.dev', senha: 'Senha@123' });
    el('cadastro-erro').should('have.text', 'Este e-mail já está cadastrado.');
  });

  it('CT-28 · cadastro novo entra direto e fica gravado no banco', () => {
    const email = `qa${Date.now()}@qastore.dev`;
    login.cadastrar({ nome: 'Paula Nova', email, senha: 'Paula@2026' });
    el('usuario-logado').should('have.text', 'Olá, Paula');
    cy.sql('SELECT nome FROM users WHERE email = ?', email).should('deep.equal', [{ nome: 'Paula Nova' }]);
  });

  it('CT-29 · sessão expirada/adulterada desloga sozinha', () => {
    cy.window().then((w) => {
      w.localStorage.setItem('qastore.token', 'token.falso');
      w.localStorage.setItem('qastore.usuario', JSON.stringify({ id: 1, nome: 'Ana Cliente' }));
    });
    cy.visit('/#/pedidos');
    el('nav-login').should('be.visible');
  });
});
