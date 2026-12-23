import * as argon2 from 'argon2';
import { randomUUID } from 'node:crypto';
import { db, migrate, run } from './db';
(async () => {
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: pass } = process.env;
  if (!email || !pass || pass.length < 12) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (12+ characters)');
  await migrate();
  await run(`INSERT INTO users (id,email,password_hash,full_name,role,approval_status) VALUES (?,?,?,'Administrator','admin','APPROVED')`, [randomUUID(), email.toLowerCase(), await argon2.hash(pass)]);
  await db.end();
})();
