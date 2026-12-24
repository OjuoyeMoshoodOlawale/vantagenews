const test = require('node:test'), assert = require('node:assert'), argon2 = require('argon2');
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../dist/app'), { db, migrate } = require('../dist/db');
const { mailer } = require('../dist/mail');
const mails = [];
mailer.send = async (to, subject, text) => mails.push(text);
const linkToken = () => mails.at(-1).split('=').pop();

test('journalist approval is enforced by the API', async () => {
  await migrate();
  assert.match(process.env.DATABASE_URL ?? '', /_test$/, 'DATABASE_URL must end in _test');
  await db.query(`DELETE FROM sections WHERE name = 'Health'`);
  for (const t of ['articles', 'audit_logs', 'user_sessions', 'users']) await db.query(`DELETE FROM ${t}`);
  await db.query(`INSERT INTO users (id,email,password_hash,full_name,role,approval_status) VALUES (UUID(),'admin@x.ng',?,'Admin','admin','APPROVED')`, [await argon2.hash('admin-password-1')]);
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  const base = (await app.getUrl()).replace('[::1]', 'localhost') + '/api/v1';
  const call = (path, method = 'GET', body, cookie = '') => fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-requested-with': 'vantage', cookie }, body: body && JSON.stringify(body) });
  const session = async (email, password) => (await call('/auth/login', 'POST', { email, password })).headers.get('set-cookie').split(';')[0];
  try {
    const j = { email: 'j@x.ng', password: 'journalist-pass', fullName: 'Test Writer', role: 'admin', approval_status: 'APPROVED' };
    const { userId, status } = await (await call('/auth/register', 'POST', j)).json();
    assert.equal(status, 'PENDING');
    assert.equal((await call('/auth/login', 'POST', j)).status, 403);
    assert.equal((await call('/admin/users/pending')).status, 401);
    const admin = await session('admin@x.ng', 'admin-password-1');
    assert.equal((await call(`/admin/users/${userId}/approve`, 'POST', undefined, admin)).status, 409);
    const verify = { token: linkToken() };
    assert.equal((await call('/auth/verify', 'POST', verify)).status, 204);
    assert.equal((await call('/auth/verify', 'POST', verify)).status, 400);
    assert.equal((await call(`/admin/users/${userId}/approve`, 'POST', undefined, admin)).status, 200);
    assert.equal((await call('/auth/forgot', 'POST', { email: 'nobody@x.ng' })).status, 204);
    assert.equal(mails.length, 1);
    await call('/auth/forgot', 'POST', { email: j.email });
    assert.equal((await call('/auth/reset', 'POST', { token: linkToken(), password: 'brand-new-pass' })).status, 204);
    assert.equal((await call('/auth/login', 'POST', j)).status, 401);
    j.password = 'brand-new-pass';
    const writer = await session(j.email, j.password);
    assert.equal((await fetch(base.replace('/api/v1', '/cms/analytics'), { headers: { cookie: writer } })).status, 403);
    assert.equal((await call('/admin/users/pending', 'GET', undefined, writer)).status, 403);
    assert.equal((await call('/admin/analytics/articles', 'GET', undefined, writer)).status, 403);
    assert.equal((await call('/admin/analytics/articles', 'GET', undefined, admin)).status, 200);
    const art = { headline: 'A test headline for review', desk: 'Metro', body: 'x'.repeat(60) };
    const { id } = await (await call('/articles', 'POST', art, writer)).json();
    assert.equal((await call(`/articles/${id}/publish`, 'POST', {}, writer)).status, 403);
    assert.equal((await call(`/articles/${id}`, 'PUT', art, writer)).status, 404);
    assert.equal((await call(`/articles/${id}/return`, 'POST', { note: 'Add a source' }, admin)).status, 200);
    assert.equal((await call(`/articles/${id}`, 'PUT', art, writer)).status, 200);
    assert.equal((await (await call('/admin/analytics/articles', 'GET', undefined, admin)).json()).length, 0);
    assert.equal((await call(`/articles/${id}/publish`, 'POST', {}, admin)).status, 200);
    assert.equal((await (await call('/admin/analytics/articles', 'GET', undefined, admin)).json()).length, 1);
    for (const e of [{ kind: 'view' }, { kind: 'click' }, { kind: 'read', seconds: 40, depth: 95 }])
      assert.equal((await call(`/track/${id}`, 'POST', e)).status, 204);
    assert.equal((await call(`/track/${id}`, 'POST', { kind: 'read', seconds: -1, depth: 500 })).status, 400);
    assert.equal((await call('/track/999999', 'POST', { kind: 'view' })).status, 404);
    const [row] = await (await call('/admin/analytics/articles', 'GET', undefined, admin)).json();
    assert.deepStrictEqual([row.views, row.clicks, row.seconds, row.completion], [1, 1, 40, 100]);
    const sum = await (await call('/admin/analytics/summary?days=7', 'GET', undefined, admin)).json();
    assert.deepStrictEqual([sum.views, sum.clicks, sum.average, sum.median, sum.depth], [1, 1, 40, 40, [100, 100, 100, 100]]);
    assert.equal((await call('/admin/analytics/summary?days=5', 'GET', undefined, admin)).status, 400);
    assert.equal((await call('/admin/analytics/summary', 'GET', undefined, writer)).status, 403);
    assert.equal((await call('/sections', 'POST', { name: 'Health' }, writer)).status, 403);
    assert.equal((await call('/sections', 'POST', { name: 'Health' }, admin)).status, 201);
    assert.ok((await (await call('/sections')).json()).includes('Health'));
    const post = await (await call('/articles', 'POST', { ...art, headline: 'Admin posts in the health section', desk: 'Health' }, admin)).json();
    assert.equal(post.status, 'PUBLISHED');
    const edit = { ...art, headline: 'Admin edited the health headline', desk: 'Health' };
    assert.equal((await call(`/articles/${post.id}`, 'PUT', edit, writer)).status, 404);
    assert.equal((await (await call(`/articles/${post.id}`, 'PUT', edit, admin)).json()).status, 'PUBLISHED');
    assert.equal((await call('/admin/analytics/daily', 'GET', undefined, admin)).status, 200);
    await call('/sections/Health', 'PUT', { visible: false }, admin);
    assert.equal((await call('/articles', 'POST', { ...art, headline: 'Posting to a hidden section', desk: 'Health' }, writer)).status, 400);
    const upload = (bytes) => { const f = new FormData(); f.append('photo', new Blob([bytes]), 'p.png'); return fetch(base + '/uploads', { method: 'POST', headers: { cookie: writer, 'x-requested-with': 'vantage' }, body: f }); };
    assert.equal((await upload(Buffer.from('<svg onload=alert(1)>'))).status, 400);
    const png = await require('sharp')({ create: { width: 20, height: 20, channels: 3, background: '#000' } }).png().toBuffer();
    const { image } = await (await upload(png)).json();
    assert.match(image, /^[a-f0-9]{32}\.jpg$/);
    assert.equal((await call('/articles', 'POST', { ...art, headline: 'Another story with a photo', image: '../x.jpg' }, writer)).status, 400);
    assert.equal((await call('/articles', 'POST', { ...art, headline: 'Another story with a photo', image }, writer)).status, 200 + 1);
    require('node:fs').unlinkSync(require('node:path').join(__dirname, '../public/img', image));
    await db.query(`UPDATE articles SET headline = '<script>x</script>' WHERE id = ?`, [id]);
    const html = await (await fetch(base.replace('/api/v1', `/news/${id}`))).text();
    assert.ok(html.includes('&#60;script&#62;x') && !html.includes('<script>x'));
    const site = base.replace('/api/v1', '/news');
    const found = await (await fetch(site + '/search?q=' + encodeURIComponent('<script>x'))).text();
    assert.ok(found.includes(`/news/${id}`) && !found.includes('<script>x'));
    assert.ok((await (await fetch(site + '/search?q=%25%25%25')).text()).includes('No matching stories'));
    assert.equal((await fetch(site + '/archive?month=2026-13&page=-4')).status, 200);
    const people = await (await fetch(site + '/authors')).text();
    assert.ok(people.includes(userId) && !people.includes(j.email));
    assert.equal((await fetch(site + '/authors/' + userId)).status, 200);
    assert.equal((await fetch(site + '/authors/00000000-0000-0000-0000-000000000000')).status, 404);
    const [own] = await db.query(`INSERT INTO articles (author_id, headline, desk, body, status) SELECT id, 'Admin own submission', 'Metro', 'x', 'SUBMITTED' FROM users WHERE email = 'admin@x.ng'`);
    assert.equal((await call(`/articles/${own.insertId}/publish`, 'POST', {}, admin)).status, 200);
    for (const hub of ['Investigations', 'Opinion', 'Special%20Reports', 'Explainers'])
      assert.equal((await fetch(site + '?desk=' + hub)).status, 200);
    await call(`/admin/users/${userId}/suspend`, 'POST', undefined, admin);
    assert.equal((await call('/admin/users/pending', 'GET', undefined, writer)).status, 401);
    assert.equal((await db.query('SELECT count(*) n FROM audit_logs'))[0][0].n, 2);
  } finally { await app.close(); }
});

test('lockout after five failures, and writes need the CSRF header', async () => {
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  const url = (await app.getUrl()).replace('[::1]', 'localhost') + '/api/v1/auth/';
  const post = (path, body, header = 'vantage') => fetch(url + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': header }, body: JSON.stringify(body) });
  const login = (password) => post('login', { email: 'admin@x.ng', password }).then((r) => r.status);
  try {
    assert.equal((await post('logout', {}, '')).status, 403);
    await db.query(`UPDATE users SET failed_logins = 4 WHERE email = 'admin@x.ng'`);
    assert.equal(await login('wrong-password'), 401);
    assert.equal(await login('admin-password-1'), 401);
    await db.query(`UPDATE users SET locked_until = now() - INTERVAL 1 SECOND WHERE email = 'admin@x.ng'`);
    assert.equal(await login('admin-password-1'), 200);
  } finally { await app.close(); }
});

test.after(() => db.end());
