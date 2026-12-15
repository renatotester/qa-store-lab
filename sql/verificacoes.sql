-- ============================================================================
-- QA Store · Consultas de verificação de integridade
-- Cada consulta procura INCONSISTÊNCIAS: o resultado esperado é ZERO linhas.
-- São executadas automaticamente por tests/sql/integridade.test.js
-- e podem ser rodadas à mão em qualquer cliente SQLite (ex.: DB Browser).
-- ============================================================================

-- @nome: estoque nunca fica negativo
SELECT id, sku, estoque
FROM products
WHERE estoque < 0;

-- @nome: total do pedido = subtotal - desconto + frete
SELECT id, subtotal, desconto, frete, total
FROM orders
WHERE total <> subtotal - desconto + frete;

-- @nome: subtotal do pedido = soma dos itens
SELECT o.id, o.subtotal, SUM(oi.qtd * oi.preco_unit) AS soma_itens
FROM orders o
JOIN order_items oi ON oi.order_id = o.id
GROUP BY o.id
HAVING o.subtotal <> SUM(oi.qtd * oi.preco_unit);

-- @nome: frete grátis só a partir de R$ 200,00
SELECT id, subtotal, frete
FROM orders
WHERE (subtotal >= 20000 AND frete <> 0)
   OR (subtotal < 20000 AND frete <> 1990);

-- @nome: todo pedido tem ao menos um item
SELECT o.id
FROM orders o
LEFT JOIN order_items oi ON oi.order_id = o.id
WHERE oi.order_id IS NULL;

-- @nome: itens não apontam para produto ou pedido inexistente
SELECT oi.*
FROM order_items oi
LEFT JOIN products p ON p.id = oi.product_id
LEFT JOIN orders o ON o.id = oi.order_id
WHERE p.id IS NULL OR o.id IS NULL;

-- @nome: cupom usado no pedido existe e não estava expirado na data da compra
SELECT o.id, o.cupom, c.expira_em, o.criado_em
FROM orders o
LEFT JOIN coupons c ON c.codigo = o.cupom
WHERE o.cupom IS NOT NULL
  AND (c.codigo IS NULL OR (c.expira_em IS NOT NULL AND c.expira_em < o.criado_em));

-- @nome: cupom de primeira compra usado no máximo uma vez por cliente
SELECT o.user_id, o.cupom, COUNT(*) AS usos
FROM orders o
JOIN coupons c ON c.codigo = o.cupom
WHERE c.primeira_compra = 1 AND o.status = 'CONFIRMADO'
GROUP BY o.user_id, o.cupom
HAVING COUNT(*) > 1;

-- @nome: senhas nunca guardadas em texto puro
SELECT id, email
FROM users
WHERE senha_hash NOT LIKE '%:%' OR length(senha_hash) < 90;

-- @nome: e-mails gravados em minúsculas (evita contas duplicadas)
SELECT id, email
FROM users
WHERE email <> lower(email);
