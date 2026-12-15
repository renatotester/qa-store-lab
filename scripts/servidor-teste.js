// Sobe a loja em modo de teste: banco separado e rota de reset habilitada.
// Uso: npm run start:teste   (com BUGS=frete,estoque,cupom para o "modo bug")
const path = require('node:path');

process.env.DB_PATH ||= path.join(__dirname, '..', 'data', 'teste.db');
process.env.TEST_RESET_TOKEN ||= 'reset-local';
process.env.TOKEN_SECRET ||= 'segredo-de-teste';

require('../src/server');
