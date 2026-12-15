const path = require('node:path');
const { defineConfig } = require('cypress');

// Mesmo banco usado por "npm run start:teste".
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data', 'teste.db');

module.exports = defineConfig({
  reporter: 'cypress-mochawesome-reporter',
  reporterOptions: {
    reportDir: 'relatorios/e2e',
    reportPageTitle: 'QA Store · Testes E2E (Cypress)',
    charts: true,
    embeddedScreenshots: true,
    inlineAssets: true,
    saveJson: true,
  },
  retries: { runMode: 1, openMode: 0 },
  viewportWidth: 1280,
  viewportHeight: 800,
  video: false,
  e2e: {
    baseUrl: process.env.BASE_URL || 'http://localhost:3000',
    env: { resetToken: process.env.TEST_RESET_TOKEN || 'reset-local' },
    setupNodeEvents(on, config) {
      require('cypress-mochawesome-reporter/plugin')(on);
      on('task', {
        // Consulta SQL direto no banco da loja, para validar o efeito das ações da tela.
        sql({ consulta, parametros = [] }) {
          const { DatabaseSync } = require('node:sqlite');
          const db = new DatabaseSync(DB_PATH, { readOnly: true });
          try {
            return db.prepare(consulta).all(...parametros).map((linha) => ({ ...linha }));
          } finally {
            db.close();
          }
        },
      });
      return config;
    },
  },
});
