const test = require('node:test'), assert = require('node:assert');
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../dist/app'), { db, migrate } = require('../dist/db'), { mailer } = require('../dist/mail');

test('reader accounts stay separate from staff', async () => {
  assert.match(process.env.DATABASE_URL ?? '', /_test$/);
  await migrate();
  await db.query('DELETE FROM readers');
  const mails = [];
  mailer.send = async (to, subject, body) => mails.push(body);
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  const root = (await app.getUrl()).replace('[::1]', 'localhost');
  const call = (path, body, cookie = '', method = body ? 'POST' : 'GET') => fetch(root + '/api/v1/' + path, { method, headers: { 'content-type': 'application/json', 'x-requested-with': 'vantage', cookie }, body: body && JSON.stringify(body) });
  const who = { name: 'Reader One', email: 'r1@x.ng', password: 'reader-password' };
  try {
    assert.equal((await call('readers/register', who)).status, 204);
    const token = mails[0].split('=').pop();
    assert.equal((await call('readers/login', who)).status, 401);
    assert.equal((await call('readers/verify', { token, password: 'someone-else' })).status, 400);
    assert.equal((await call('readers/verify', { token, password: who.password })).status, 204);
    const cookie = (await call('readers/login', who)).headers.get('set-cookie').split(';')[0];
    assert.equal((await call('readers/me', null, cookie)).status, 200);
    for (const staff of ['articles/mine', 'media', 'admin/users']) assert.equal((await call(staff, null, cookie)).status, 401);
    assert.equal((await call('readers/saved/999999', {}, cookie)).status, 404);
    assert.equal((await call('readers/register', who)).status, 204);
    assert.equal(mails.length, 1);
    assert.equal((await fetch(root + '/news/account')).status, 200);
    assert.equal((await call('readers/delete', { password: who.password }, cookie)).status, 204);
    assert.equal((await call('readers/me', null, cookie)).status, 401);
  } finally { await app.close(); await db.end(); }
});
