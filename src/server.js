const { criarApp } = require('./app');

const PORTA = Number(process.env.PORT) || 3000;
const app = criarApp();

app.listen(PORTA, () => {
  const bugs = process.env.BUGS ? ` [MODO BUG: ${process.env.BUGS}]` : '';
  console.log(`QA Store rodando em http://localhost:${PORTA}${bugs}`);
});
