// Senhas com scrypt + token assinado com HMAC (formato parecido com JWT, sem dependência).
const crypto = require('node:crypto');

const SEGREDO = process.env.TOKEN_SECRET || crypto.randomBytes(32).toString('hex');
const VALIDADE_MS = 2 * 60 * 60 * 1000; // 2 horas

function hashSenha(senha) {
  const sal = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(senha, sal, 32).toString('hex');
  return `${sal}:${hash}`;
}

function conferirSenha(senha, guardado) {
  const [sal, hash] = guardado.split(':');
  const calculado = crypto.scryptSync(senha, sal, 32);
  return crypto.timingSafeEqual(calculado, Buffer.from(hash, 'hex'));
}

const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
const assinar = (dados) => crypto.createHmac('sha256', SEGREDO).update(dados).digest('base64url');

function gerarToken(userId, agora = Date.now()) {
  const corpo = b64({ sub: userId, exp: agora + VALIDADE_MS });
  return `${corpo}.${assinar(corpo)}`;
}

/** Devolve o id do usuário ou null se o token for inválido/expirado. */
function lerToken(token, agora = Date.now()) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [corpo, assinatura] = token.split('.');
  const esperado = assinar(corpo);
  if (
    !assinatura ||
    assinatura.length !== esperado.length ||
    !crypto.timingSafeEqual(Buffer.from(assinatura), Buffer.from(esperado))
  ) {
    return null;
  }
  try {
    const { sub, exp } = JSON.parse(Buffer.from(corpo, 'base64url').toString());
    return exp > agora ? sub : null;
  } catch {
    return null;
  }
}

// Regra de senha: 8+ caracteres, com letra maiúscula, minúscula, número e símbolo.
function senhaForte(senha) {
  return (
    typeof senha === 'string' &&
    senha.length >= 8 &&
    /[a-z]/.test(senha) &&
    /[A-Z]/.test(senha) &&
    /\d/.test(senha) &&
    /[^A-Za-z0-9]/.test(senha)
  );
}

module.exports = { hashSenha, conferirSenha, gerarToken, lerToken, senhaForte };
