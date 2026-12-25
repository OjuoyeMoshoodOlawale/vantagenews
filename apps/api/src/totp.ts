// Time-based one-time codes (RFC 6238), as used by authenticator apps.
import { createHmac, randomBytes } from 'node:crypto';
import { run } from './db';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const newSecret = () => Array.from(randomBytes(32), (b) => ALPHABET[b % 32]).join('');

export function codeAt(secret: string, step: number) {
  const bits = [...secret].map((c) => ALPHABET.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', key).update(msg).digest();
  const n = h.readUInt32BE(h[h.length - 1] & 15) & 0x7fffffff;
  return String(n % 1_000_000).padStart(6, '0');
}

// Accepts 30 seconds either side for clock drift. Each code works once.
export async function useCode(userId: string, secret: string, code: unknown) {
  const now = Math.floor(Date.now() / 30_000);
  const step = [now - 1, now, now + 1].find((s) => codeAt(secret, s) === String(code ?? '').replace(/\s/g, ''));
  if (step === undefined) return false;
  return !!(await run('UPDATE users SET totp_last_step = ? WHERE id = ? AND (totp_last_step IS NULL OR totp_last_step < ?)', [step, userId, step])).affectedRows;
}
