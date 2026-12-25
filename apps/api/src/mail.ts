import { createTransport } from 'nodemailer';
import { randomBytes } from 'node:crypto';
import { sha } from './auth';
import { all, run } from './db';

// An object so tests can replace send().
export const mailer = {
  async send(to: string, subject: string, text: string) {
    if (process.env.SMTP_URL) await createTransport(process.env.SMTP_URL).sendMail({ from: process.env.MAIL_FROM, to, subject, text });
    else if (process.env.NODE_ENV !== 'production') console.log(`[mail to ${to}] ${text}`);
    else throw new Error('SMTP_URL is not set');
  },
};

// Stores only the hash. A new link replaces the previous one. The token sits after # so servers never log it.
export async function sendLink(userId: string, email: string, purpose: 'verify' | 'reset') {
  const ttl = purpose === 'verify' ? 1440 : 30;
  // At most one email a minute per account and purpose, so nobody can flood an inbox.
  if ((await all('SELECT 1 FROM email_tokens WHERE user_id = ? AND purpose = ? AND expires_at > now() + INTERVAL ? MINUTE', [userId, purpose, ttl - 1])).length) return;
  const t = randomBytes(32).toString('hex');
  await run('DELETE FROM email_tokens WHERE user_id = ? AND purpose = ?', [userId, purpose]);
  await run('INSERT INTO email_tokens VALUES (?,?,?, now() + INTERVAL ? MINUTE)', [sha(t), userId, purpose, ttl]);
  const link = `${(process.env.PUBLIC_URL ?? 'http://localhost:3000').replace(/\/$/, '')}/${purpose === 'verify' ? 'verify-email' : 'reset-password'}#${purpose}=${t}`;
  const subject = purpose === 'verify' ? 'Verify your VANTAGE CMS email' : 'Reset your VANTAGE CMS password';
  void mailer.send(email, subject, `${subject}: ${link}`).catch((e) => console.error('Mail failed:', e.message));
}
