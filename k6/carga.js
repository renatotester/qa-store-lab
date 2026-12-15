// Teste de carga da QA Store com k6.
// Três perfis de usuário rodando ao mesmo tempo, como numa loja real:
//   navegantes  → só olham o catálogo (a maioria)
//   indecisos   → montam carrinho e cotam frete/cupom
//   compradores → compram e (para não esgotar o estoque) cancelam em seguida
// Os "thresholds" são o critério de aceite: se algum estourar, o k6 sai com erro e o CI reprova.
//
// Uso: k6 run k6/carga.js            (BASE_URL=http://localhost:3000 por padrão)
//      k6 run -e PERFIL=fumaca k6/carga.js   (versão curta, 10 s)
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Trend, Counter } from 'k6/metrics';
import { textSummary } from 'https://jslib.k6.io/k6-summary/0.1.0/index.js';
import { htmlReport } from 'https://raw.githubusercontent.com/benc-uk/k6-reporter/2.4.0/dist/bundle.js';

const BASE = __ENV.BASE_URL || 'http://localhost:3000';
const CURTO = __ENV.PERFIL === 'fumaca';

const tempoCompra = new Trend('tempo_compra_ms', true);
const pedidosCriados = new Counter('pedidos_criados');

export const options = {
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
  scenarios: {
    navegantes: {
      executor: 'ramping-vus',
      exec: 'navegar',
      startVUs: 0,
      stages: CURTO
        ? [{ duration: '5s', target: 5 }, { duration: '5s', target: 5 }]
        : [
            { duration: '15s', target: 20 }, // subida
            { duration: '30s', target: 20 }, // patamar
            { duration: '15s', target: 40 }, // pico
            { duration: '10s', target: 0 },  // descida
          ],
    },
    indecisos: {
      executor: 'constant-vus',
      exec: 'cotar',
      vus: CURTO ? 2 : 10,
      duration: CURTO ? '10s' : '70s',
    },
    compradores: {
      executor: 'constant-arrival-rate',
      exec: 'comprar',
      rate: CURTO ? 2 : 5, // compras por segundo
      timeUnit: '1s',
      duration: CURTO ? '10s' : '70s',
      preAllocatedVUs: 5,
      maxVUs: 20,
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],                       // menos de 1% de erro
    http_req_duration: ['p(95)<500', 'p(99)<1000'],       // 95% abaixo de 500 ms
    'http_req_duration{endpoint:catalogo}': ['p(95)<300'],
    'http_req_duration{endpoint:cotacao}': ['p(95)<300'],
    tempo_compra_ms: ['p(95)<800'],
    checks: ['rate>0.99'],
  },
};

const JSON_HEADERS = { 'Content-Type': 'application/json' };

// Roda uma vez antes de tudo: faz login e entrega o token para os compradores.
export function setup() {
  const r = http.post(`${BASE}/api/auth/login`, JSON.stringify({ email: 'bruno@qastore.dev', senha: 'Senha@123' }), {
    headers: JSON_HEADERS,
  });
  if (r.status !== 200) throw new Error(`Login falhou (${r.status}). A loja está rodando em ${BASE}?`);
  return { token: r.json('token') };
}

export function navegar() {
  group('catálogo', () => {
    const lista = http.get(`${BASE}/api/products`, { tags: { endpoint: 'catalogo' } });
    check(lista, {
      'catálogo 200': (r) => r.status === 200,
      'catálogo tem produtos': (r) => r.json().length > 0,
    });
    const busca = http.get(`${BASE}/api/products?busca=mouse`, { tags: { endpoint: 'catalogo' } });
    check(busca, { 'busca 200': (r) => r.status === 200 });
    const id = 1 + Math.floor(Math.random() * 11);
    const detalhe = http.get(`${BASE}/api/products/${id}`, { tags: { endpoint: 'detalhe' } });
    check(detalhe, { 'detalhe 200': (r) => r.status === 200 });
  });
  sleep(1 + Math.random() * 2); // tempo de leitura da página
}

export function cotar() {
  const corpo = {
    itens: [
      { produtoId: 2, qtd: 1 + Math.floor(Math.random() * 3) },
      { produtoId: 6, qtd: 1 + Math.floor(Math.random() * 4) },
    ],
    cupom: Math.random() < 0.5 ? 'QA10' : undefined,
  };
  const r = http.post(`${BASE}/api/cart/quote`, JSON.stringify(corpo), { headers: JSON_HEADERS, tags: { endpoint: 'cotacao' } });
  check(r, {
    'cotação 200': (res) => res.status === 200,
    'total = subtotal − desconto + frete': (res) => {
      const q = res.json();
      return q.total === q.subtotal - q.desconto + q.frete;
    },
  });
  sleep(1);
}

export function comprar({ token }) {
  const headers = { ...JSON_HEADERS, Authorization: `Bearer ${token}` };
  const r = http.post(`${BASE}/api/orders`, JSON.stringify({ itens: [{ produtoId: 6, qtd: 1 }] }), {
    headers,
    tags: { endpoint: 'compra' },
  });
  tempoCompra.add(r.timings.duration);
  const ok = check(r, { 'compra 201': (res) => res.status === 201 });
  if (!ok) return;
  pedidosCriados.add(1);
  const c = http.post(`${BASE}/api/orders/${r.json('id')}/cancel`, null, { headers, tags: { endpoint: 'cancelamento' } });
  check(c, { 'cancelamento 200': (res) => res.status === 200 });
}

// Gera relatório em HTML (para o GitHub Pages) + resumo no terminal + JSON.
export function handleSummary(data) {
  const pasta = __ENV.RELATORIO_DIR || 'relatorios/carga';
  return {
    [`${pasta}/index.html`]: htmlReport(data, { title: 'QA Store · Teste de carga (k6)' }),
    [`${pasta}/resumo.json`]: JSON.stringify(data, null, 2),
    stdout: textSummary(data, { indent: ' ', enableColors: true }),
  };
}
