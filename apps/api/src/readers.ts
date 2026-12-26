import { BadRequestException, Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseIntPipe, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import * as argon2 from 'argon2';
import { randomBytes, randomUUID } from 'node:crypto';
import { sha, text } from './auth';
import { all, run } from './db';
import { mailer } from './mail';
import { sectionNames } from './sections';

// Readers have their own tables and cookie, so a reader session never works on a staff route.
const COOKIE = 'vn_reader';
const options = () => ({ httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/' });
const session = (req: any) => /(?:^|;\s*)vn_reader=([a-f0-9]{64})/.exec(req.headers.cookie ?? '')?.[1];
const emailOf = (b: any) => {
  const e = text(b?.email, 5, 254).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new BadRequestException('Invalid email');
  return e;
};
const current = async (req: any) => {
  const t = session(req);
  const [r] = t ? await all('SELECT r.id, r.name, r.email, r.password_hash, r.history_on FROM reader_sessions s JOIN readers r ON r.id = s.reader_id WHERE s.token_hash = ? AND s.expires_at > now()', [sha(t)]) : [];
  if (!r) throw new UnauthorizedException('Please sign in');
  return r;
};

async function sendLink(id: string, email: string, purpose: 'verify' | 'reset') {
  const ttl = purpose === 'verify' ? 1440 : 30;
  if ((await all('SELECT 1 FROM reader_tokens WHERE reader_id = ? AND purpose = ? AND expires_at > now() + INTERVAL ? MINUTE', [id, purpose, ttl - 1])).length) return;
  const t = randomBytes(32).toString('hex');
  await run('DELETE FROM reader_tokens WHERE reader_id = ? AND purpose = ?', [id, purpose]);
  await run('INSERT INTO reader_tokens VALUES (?,?,?, now() + INTERVAL ? MINUTE)', [sha(t), id, purpose, ttl]);
  const link = `${(process.env.PUBLIC_URL ?? 'http://localhost:3000').replace(/\/$/, '')}/news/account#${purpose}=${t}`;
  void mailer.send(email, purpose === 'verify' ? 'Activate your VANTAGE NEWS account' : 'Reset your VANTAGE NEWS password', `Open this link: ${link}`)
    .catch((e) => console.error('Mail failed:', e.message));
}

const tokenOwner = async (value: unknown, purpose: string) => {
  const [r] = await all('SELECT r.id, r.password_hash FROM reader_tokens t JOIN readers r ON r.id = t.reader_id WHERE t.token_hash = ? AND t.purpose = ? AND t.expires_at > now()', [sha(text(value, 64, 64)), purpose]);
  if (!r) throw new BadRequestException('This link is invalid or has expired');
  return r;
};

@Controller('api/v1/readers')
export class ReadersController {
  // Always the same answer, so nobody can find out who has an account.
  @Post('register') @HttpCode(204) @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async register(@Body() b: any) {
    const email = emailOf(b);
    const name = text(b.name, 2, 100).trim();
    const hash = await argon2.hash(text(b.password, 10, 200));
    const [r] = await all('SELECT id, verified_at FROM readers WHERE email = ?', [email]);
    if (r?.verified_at) return;
    const id = r?.id ?? randomUUID();
    await run('INSERT INTO readers (id, email, name, password_hash) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE name = VALUES(name), password_hash = VALUES(password_hash)', [id, email, name, hash]);
    await sendLink(id, email, 'verify');
  }

  // Needs the link AND the password, so someone who signs up with your email cannot get in.
  @Post('verify') @HttpCode(204) @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async verify(@Body() b: any) {
    const r = await tokenOwner(b?.token, 'verify');
    if (!(await argon2.verify(r.password_hash, text(b.password, 1, 200)))) throw new BadRequestException('Wrong password for this account');
    await run('UPDATE readers SET verified_at = now() WHERE id = ?', [r.id]);
    await run('DELETE FROM reader_tokens WHERE reader_id = ?', [r.id]);
  }

  @Post('login') @HttpCode(204) @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async login(@Body() b: any, @Res({ passthrough: true }) res: any) {
    const [r] = await all('SELECT id, password_hash, verified_at, locked_until > now() locked FROM readers WHERE email = ?', [emailOf(b)]);
    const denied = new UnauthorizedException('Wrong email or password, account not activated, or locked for 15 minutes');
    if (!r || r.locked) throw denied;
    if (!(await argon2.verify(r.password_hash, text(b.password, 1, 200)))) {
      await run(`UPDATE readers SET locked_until = IF(failed_logins >= 4, now() + INTERVAL 15 MINUTE, locked_until), failed_logins = IF(failed_logins >= 4, 0, failed_logins + 1) WHERE id = ?`, [r.id]);
      throw denied;
    }
    if (!r.verified_at) throw denied;
    await run('UPDATE readers SET failed_logins = 0, locked_until = NULL WHERE id = ?', [r.id]);
    const t = randomBytes(32).toString('hex');
    await run('INSERT INTO reader_sessions VALUES (?,?, now() + INTERVAL 30 DAY)', [sha(t), r.id]);
    res.cookie(COOKIE, t, { ...options(), maxAge: 30 * 86_400_000 });
  }

  @Post('logout') @HttpCode(204)
  async logout(@Req() req: any, @Res({ passthrough: true }) res: any) {
    const t = session(req);
    if (t) await run('DELETE FROM reader_sessions WHERE token_hash = ?', [sha(t)]);
    res.clearCookie(COOKIE, options());
  }

  @Post('forgot') @HttpCode(204) @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async forgot(@Body() b: any) {
    const [r] = await all('SELECT id, email FROM readers WHERE email = ?', [emailOf(b)]);
    if (r) await sendLink(r.id, r.email, 'reset');
  }

  @Post('reset') @HttpCode(204) @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async reset(@Body() b: any) {
    const hash = await argon2.hash(text(b?.password, 10, 200));
    const r = await tokenOwner(b.token, 'reset');
    await run('UPDATE readers SET password_hash = ?, verified_at = COALESCE(verified_at, now()), failed_logins = 0, locked_until = NULL WHERE id = ?', [hash, r.id]);
    await run('DELETE FROM reader_tokens WHERE reader_id = ?', [r.id]);
    await run('DELETE FROM reader_sessions WHERE reader_id = ?', [r.id]);
  }

  @Get('me')
  async me(@Req() req: any) {
    const r = await current(req);
    const saved = await all(`SELECT a.id, a.headline, a.desk FROM saved_articles s JOIN articles a ON a.id = s.article_id WHERE s.reader_id = ? AND a.status = 'PUBLISHED' ORDER BY s.created_at DESC LIMIT 200`, [r.id]);
    const history = await all(`SELECT a.id, a.headline FROM reading_history h JOIN articles a ON a.id = h.article_id WHERE h.reader_id = ? AND a.status = 'PUBLISHED' ORDER BY h.read_at DESC LIMIT 50`, [r.id]);
    const [n] = await all('SELECT topics FROM subscribers WHERE email = ? AND confirmed_at IS NOT NULL', [r.email]);
    return { name: r.name, email: r.email, saved, history, historyOn: !!r.history_on, subscribed: !!n, topics: n?.topics ? n.topics.split(',') : [], sections: await sectionNames() };
  }

  // Silent for visitors who are signed out or have history off.
  @Post('history/:id') @HttpCode(204)
  async record(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    const r = await current(req).catch(() => null);
    if (!r?.history_on) return;
    await run(`INSERT INTO reading_history (reader_id, article_id) SELECT ?, id FROM articles WHERE id = ? AND status = 'PUBLISHED' ON DUPLICATE KEY UPDATE read_at = now()`, [r.id, id]);
  }

  @Post('history-setting') @HttpCode(204)
  async historySetting(@Body() b: any, @Req() req: any) {
    const r = await current(req);
    if (b?.clear === true) await run('DELETE FROM reading_history WHERE reader_id = ?', [r.id]);
    if (typeof b?.on === 'boolean') await run('UPDATE readers SET history_on = ? WHERE id = ?', [b.on, r.id]);
  }

  // The address is already verified, so no second confirmation email is needed.
  @Post('newsletter') @HttpCode(204)
  async newsletter(@Body() b: any, @Req() req: any) {
    const r = await current(req);
    if (b?.subscribed !== true) return void (await run('DELETE FROM subscribers WHERE email = ?', [r.email]));
    const allowed = await sectionNames();
    const topics = (Array.isArray(b.topics) ? b.topics : []).filter((t: unknown) => allowed.includes(t as string)).join(',').slice(0, 500);
    await run('INSERT INTO subscribers (email, token, confirmed_at, sent_at, topics) VALUES (?,?, now(), now(), ?) ON DUPLICATE KEY UPDATE confirmed_at = COALESCE(confirmed_at, now()), topics = VALUES(topics)',
      [r.email, randomBytes(32).toString('hex'), topics]);
  }

  @Post('saved/:id') @HttpCode(204)
  async save(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    const r = await current(req);
    const [a] = await all(`SELECT 1 FROM articles WHERE id = ? AND status = 'PUBLISHED'`, [id]);
    if (!a) throw new NotFoundException();
    await run('INSERT IGNORE INTO saved_articles (reader_id, article_id) VALUES (?,?)', [r.id, id]);
  }

  @Delete('saved/:id') @HttpCode(204)
  async unsave(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    await run('DELETE FROM saved_articles WHERE reader_id = ? AND article_id = ?', [(await current(req)).id, id]);
  }

  // Password again, then the account, its sessions and saved list are removed.
  @Post('delete') @HttpCode(204) @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async remove(@Body() b: any, @Req() req: any, @Res({ passthrough: true }) res: any) {
    const r = await current(req);
    if (!(await argon2.verify(r.password_hash, text(b?.password, 1, 200)))) throw new BadRequestException('Wrong password');
    await run('DELETE FROM subscribers WHERE email = ?', [r.email]);
    await run('DELETE FROM readers WHERE id = ?', [r.id]);
    res.clearCookie(COOKIE, options());
  }
}
