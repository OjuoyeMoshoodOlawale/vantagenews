import { demo } from './demo';
import * as argon2 from 'argon2';
import { randomUUID } from 'node:crypto';
import { all, db, migrate, run } from './db';
// Demo accounts and sample data. Never run against production.
(async () => {
  const site = process.env.PUBLIC_URL ?? 'http://localhost:3000';
  if (process.env.NODE_ENV === 'production' || !/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(site)) throw new Error('Refusing to seed: demo passwords are public. This looks like a live site.');
  await migrate();
  const hash = await argon2.hash('Demo-Pass-2026!');
  for (const [email, name, role, status] of [
    ['admin@demo.test', 'Demo Admin', 'admin', 'APPROVED'],
    ['adaeze@demo.test', 'Adaeze Okafor', 'journalist', 'APPROVED'],
    ['tunde@demo.test', 'Tunde Bakare', 'journalist', 'APPROVED'],
    ['editor@demo.test', 'Ngozi Eze', 'editor', 'APPROVED'],
    ['chidi@demo.test', 'Chidi Nwosu', 'journalist', 'APPROVED'],
    ['amina@demo.test', 'Amina Bello', 'journalist', 'PENDING'],
    ['emeka@demo.test', 'Emeka Obi', 'journalist', 'PENDING'],
  ]) await run('INSERT IGNORE INTO users (id,email,password_hash,full_name,role,approval_status) VALUES (?,?,?,?,?,?)', [randomUUID(), email, hash, name, role, status]);
  const [author] = await all(`SELECT id FROM users WHERE email = 'chidi@demo.test'`);
  for (const a of [
    ['Nigeria’s 2027 economic outlook: reform meets inflation', 'Business', 184210, 94120, 312, 74],
    ['Inside the grid: how power contracts stalled five substations', 'Investigations', 142890, 68310, 408, 79],
    ['Senate tax reform debate enters crucial committee vote', 'Politics', 119440, 52840, 245, 62],
    ['Apapa port automation cuts container clearance delays', 'Business', 96310, 31450, 234, 68],
    ['Fuel queue relief expected across three states', 'Metro', 61200, 64200, 42, 24],
  ]) await run(`INSERT IGNORE INTO articles (author_id,headline,desk,views,clicks,avg_read_seconds,completion_pct,status) VALUES (?,?,?,?,?,?,?,'PUBLISHED')`, [author.id, ...a]);
  await run(`UPDATE articles SET body = 'Sample article text for local testing. This is not a real news report.' WHERE body IS NULL`);
  await run(`UPDATE users SET email_verified_at = now() WHERE email LIKE '%@demo.test' AND email_verified_at IS NULL`);
  for (const [start, n] of [['Nigeria’s 2027', 1], ['Senate tax', 2], ['Apapa port', 3], ['Fuel queue', 8]])
    await run('UPDATE articles SET image = ? WHERE headline LIKE ? AND image IS NULL', [`demo-${n}.jpg`, `${start}%`]);
  await run('INSERT IGNORE INTO readers (id,email,name,password_hash,verified_at) VALUES (?,?,?,?, now())', [randomUUID(), 'reader@demo.test', 'Demo Reader', hash]);
  await demo();
  if (!(await all('SELECT 1 FROM ads LIMIT 1')).length)
    await run(`INSERT INTO ads (title, advertiser, url, placement, starts, ends) VALUES ('Get the Vantage Briefing in your inbox', 'House ad (demo)', ?, 'home', CURDATE(), CURDATE() + INTERVAL 90 DAY)`,
      [`${(process.env.PUBLIC_URL ?? 'http://localhost:3000').replace(/\/$/, '')}/news/newsletter`]);
  console.log('Demo data ready');
  await db.end();
})();
