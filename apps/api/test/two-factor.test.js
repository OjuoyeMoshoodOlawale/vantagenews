const test = require('node:test'), assert = require('node:assert'), argon2 = require('argon2');
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../dist/app'), { db, migrate } = require('../dist/db'), { codeAt } = require('../dist/totp');

test('codes match the RFC 6238 test value', () => assert.equal(codeAt('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 1), '287082'));

test('two-factor sign-in', async () => {
  assert.match(process.env.DATABASE_URL ?? '', /_test$/);
  await migrate();
  await db.query(`DELETE FROM users WHERE email = 'two@x.ng'`);
  await db.query(`INSERT INTO users (id,email,password_hash,full_name,role,approval_status) VALUES (UUID(),'two@x.ng',?,'Two','editor','APPROVED')`, [await argon2.hash('two-factor-pass')]);
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  const url = (await app.getUrl()).replace('[::1]', 'localhost') + '/api/v1/auth/';
  const post = (path, body, cookie = '') => fetch(url + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'vantage', cookie }, body: JSON.stringify(body) });
  const login = (code) => post('login', { email: 'two@x.ng', password: 'two-factor-pass', code });
  try {
    const cookie = (await login()).headers.get('set-cookie').split(';')[0];
    const { secret } = await (await post('2fa/setup', {}, cookie)).json();
    const step = () => Math.floor(Date.now() / 30000);
    const first = codeAt(secret, step() - 1);
    assert.equal((await post('2fa/enable', { code: first }, cookie)).status, 204);
    assert.equal((await login()).status, 401);
    assert.equal((await login(first)).status, 401); // a code cannot be used twice
    assert.equal((await login(codeAt(secret, step()))).status, 200);
  } finally {
    await app.close();
    await db.query(`DELETE FROM users WHERE email = 'two@x.ng'`);
    await db.end();
  }
});
