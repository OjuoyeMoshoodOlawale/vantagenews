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
    await db.query(`INSERT INTO users (id,email,password_hash,full_name) VALUES ('00000000-0000-0000-0000-00000000000a','h@x.ng','-','H')`);
    const [a] = await db.query(`INSERT INTO articles (author_id,headline,desk,body,status,reviewed_at) VALUES ('00000000-0000-0000-0000-00000000000a','History test story','Metro','x','PUBLISHED',now())`);
    const me = async () => (await call('readers/me', null, cookie)).json();
    assert.equal((await call(`readers/history/${a.insertId}`, {})).status, 204);
    await call(`readers/history/${a.insertId}`, {}, cookie);
    assert.equal((await me()).history.length, 0); // off by default
    await call('readers/history-setting', { on: true }, cookie);
    await call(`readers/history/${a.insertId}`, {}, cookie);
    assert.equal((await me()).history.length, 1);
    await call('readers/history-setting', { clear: true }, cookie);
    assert.equal((await me()).history.length, 0);
    await call('readers/newsletter', { subscribed: true, topics: ['Metro', 'Nonsense'] }, cookie);
    assert.deepStrictEqual((await me()).topics, ['Metro']);
    await db.query(`DELETE FROM articles WHERE id = ?`, [a.insertId]);
    await db.query(`DELETE FROM users WHERE email = 'h@x.ng'`);
    assert.equal((await call('readers/register', who)).status, 204);
    assert.equal(mails.length, 1);
    assert.equal((await fetch(root + '/news/account')).status, 200);
    assert.equal((await call('admin/readers', null, cookie)).status, 401);
    assert.equal((await call('readers/delete', { password: who.password }, cookie)).status, 204);
    assert.equal((await call('readers/me', null, cookie)).status, 401);
    assert.equal((await db.query(`SELECT COUNT(*) n FROM subscribers WHERE email = ?`, [who.email]))[0][0].n, 0);
  } finally { await app.close(); await db.end(); }
});
