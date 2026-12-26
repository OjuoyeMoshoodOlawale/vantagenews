import { BadRequestException, Body, Controller, Get, HttpCode, NotFoundException, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { randomBytes } from 'node:crypto';
import { Admin, Staff, text } from './auth';
import { all, run } from './db';
import { mailer } from './mail';

const base = () => (process.env.PUBLIC_URL ?? 'http://localhost:3000').replace(/\/$/, '');

// Double opt-in: nobody is subscribed until the link in their inbox is used.
@Controller('api/v1/newsletter')
export class NewsletterController {
  @Post() @HttpCode(204) @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async subscribe(@Body() b: any) {
    const email = text(b?.email, 5, 254).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestException('Invalid email');
    const [s] = await all('SELECT token, confirmed_at, sent_at < now() - INTERVAL 10 MINUTE stale FROM subscribers WHERE email = ?', [email]);
    // Same answer in every case. One email per address per 10 minutes.
    if (s && (s.confirmed_at || !s.stale)) return;
    const token = s?.token ?? randomBytes(32).toString('hex');
    await run('INSERT INTO subscribers (email, token, sent_at) VALUES (?,?, now()) ON DUPLICATE KEY UPDATE sent_at = now()', [email, token]);
    const page = `${base()}/news/newsletter`;
    void mailer.send(email, 'Confirm your VANTAGE NEWS newsletter', `Confirm your subscription: ${page}#confirm=${token}\n\nUnsubscribe at any time: ${page}#unsubscribe=${token}`)
      .catch((e) => console.error('Mail failed:', e.message));
  }

  @Post('confirm') @HttpCode(204)
  async confirm(@Body() b: any) {
    const r = await run('UPDATE subscribers SET confirmed_at = COALESCE(confirmed_at, now()) WHERE token = ?', [text(b?.token, 64, 64)]);
    if (!r.affectedRows) throw new NotFoundException('This link is no longer valid');
  }

  @Post('unsubscribe') @HttpCode(204)
  async unsubscribe(@Body() b: any) {
    await run('DELETE FROM subscribers WHERE token = ?', [text(b?.token, 64, 64)]);
  }
}

@Controller('api/v1/admin/subscribers') @UseGuards(Staff, Admin)
export class SubscribersController {
  @Get()
  list() {
    return all('SELECT email, topics, confirmed_at, created_at FROM subscribers ORDER BY created_at DESC LIMIT 1000');
  }
}
