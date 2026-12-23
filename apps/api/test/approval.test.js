const test = require('node:test'), assert = require('node:assert'), argon2 = require('argon2');
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../dist/app'), { db, migrate } = require('../dist/db');

test('journalist approval is enforced by the API', async () => {
  await migrate();
  assert.match(process.env.DATABASE_URL ?? '', /_test$/, 'DATABASE_URL must end in _test');
  for (const t of ['articles', 'audit_logs', 'user_sessions', 'users']) await db.query(`DELETE FROM ${t}`);
  await db.query(`INSERT INTO users (id,email,password_hash,full_name,role,approval_status) VALUES (UUID(),'admin@x.ng',?,'Admin','admin','APPROVED')`, [await argon2.hash('admin-password-1')]);
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  const base = (await app.getUrl()).replace('[::1]', 'localhost') + '/api/v1';
  const call = (path, method = 'GET', body, cookie = '') => fetch(base + path, { method, headers: { 'content-type': 'application/json', cookie }, body: body && JSON.stringify(body) });
  const session = async (email, password) => (await call('/auth/login', 'POST', { email, password })).headers.get('set-cookie').split(';')[0];
  try {
    const j = { email: 'j@x.ng', password: 'journalist-pass', fullName: 'Test Writer', role: 'admin', approval_status: 'APPROVED' };
    const { userId, status } = await (await call('/auth/register', 'POST', j)).json();
    assert.equal(status, 'PENDING');
    assert.equal((await call('/auth/login', 'POST', j)).status, 403);
    assert.equal((await call('/admin/users/pending')).status, 401);
    const admin = await session('admin@x.ng', 'admin-password-1');
    assert.equal((await call(`/admin/users/${userId}/approve`, 'POST', undefined, admin)).status, 200);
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
    await db.query(`UPDATE articles SET headline = '<script>x</script>' WHERE id = ?`, [id]);
    const html = await (await fetch(base.replace('/api/v1', `/news/${id}`))).text();
    assert.ok(html.includes('&#60;script&#62;x') && !html.includes('<script>x'));
    await call(`/admin/users/${userId}/suspend`, 'POST', undefined, admin);
    assert.equal((await call('/admin/users/pending', 'GET', undefined, writer)).status, 401);
    assert.equal((await db.query('SELECT count(*) n FROM audit_logs'))[0][0].n, 2);
  } finally { await app.close(); await db.end(); }
});
