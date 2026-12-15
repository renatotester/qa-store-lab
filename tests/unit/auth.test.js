const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const auth = require('../../src/auth');

describe('Senha', () => {
  it('hash nunca guarda a senha em texto puro e usa sal aleatório', () => {
    const a = auth.hashSenha('Senha@123');
    const b = auth.hashSenha('Senha@123');
    assert.ok(!a.includes('Senha@123'));
    assert.notEqual(a, b);
  });
  it('confere a senha certa e recusa a errada', () => {
    const h = auth.hashSenha('Senha@123');
    assert.equal(auth.conferirSenha('Senha@123', h), true);
    assert.equal(auth.conferirSenha('senha@123', h), false);
  });

  const fortes = ['Senha@123', 'Abcdef1!', 'Qa-Tester2026'];
  const fracas = ['Ab1!', 'senha@123', 'SENHA@123', 'Senha1234', 'Senha@abc', '', null];
  for (const s of fortes) it(`aceita senha forte: ${s}`, () => assert.equal(auth.senhaForte(s), true));
  for (const s of fracas) it(`recusa senha fraca: ${String(s)}`, () => assert.equal(auth.senhaForte(s), false));
});

describe('Token', () => {
  it('token válido devolve o id do usuário', () => {
    assert.equal(auth.lerToken(auth.gerarToken(7)), 7);
  });
  it('token expirado é recusado', () => {
    const t = auth.gerarToken(7, Date.now() - 3 * 60 * 60 * 1000);
    assert.equal(auth.lerToken(t), null);
  });
  it('token adulterado (troca de usuário) é recusado', () => {
    const [, assinatura] = auth.gerarToken(7).split('.');
    const falso = Buffer.from(JSON.stringify({ sub: 1, exp: Date.now() + 1e7 })).toString('base64url');
    assert.equal(auth.lerToken(`${falso}.${assinatura}`), null);
  });
  for (const lixo of [undefined, '', 'abc', 'a.b', '..', 'x.y.z'])
    it(`entrada inválida "${lixo}" é recusada sem quebrar`, () => assert.equal(auth.lerToken(lixo), null));
});
