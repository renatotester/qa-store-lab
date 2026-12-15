// Comandos customizados: atalhos pela API para o teste focar só no que importa na tela.

Cypress.Commands.add('resetarBanco', () => {
  // cy.env() (Cypress 16+) lê valores sensíveis sem expô-los no navegador.
  cy.env(['resetToken']).then(({ resetToken }) => {
    cy.request({
      method: 'POST',
      url: '/api/test/reset',
      headers: { 'x-reset-token': resetToken },
      log: false,
    });
  });
});

// Login pela API (sem passar pela tela), guardado em cache com cy.session.
Cypress.Commands.add('entrarComo', (apelido) => {
  cy.fixture('usuarios').then((usuarios) => {
    const u = usuarios[apelido];
    cy.session(
      ['login', apelido],
      () => {
        cy.request('POST', '/api/auth/login', { email: u.email, senha: u.senha }).then(({ body }) => {
          window.localStorage.setItem('qastore.token', body.token);
          window.localStorage.setItem('qastore.usuario', JSON.stringify(body.usuario));
        });
      },
      { validate: () => expect(window.localStorage.getItem('qastore.token')).to.be.a('string') }
    );
  });
});

// Monta o carrinho direto no localStorage: [{ produtoId, qtd }]
Cypress.Commands.add('montarCarrinho', (itens) => {
  cy.window().then((w) => w.localStorage.setItem('qastore.carrinho', JSON.stringify(itens)));
});

Cypress.Commands.add('sql', (consulta, ...parametros) => cy.task('sql', { consulta, parametros }));

Cypress.Commands.add('estoqueDe', (sku) =>
  cy.sql('SELECT estoque FROM products WHERE sku = ?', sku).its('0.estoque')
);
