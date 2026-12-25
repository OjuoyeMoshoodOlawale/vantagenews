import { BadRequestException, Body, Controller, ForbiddenException, Get, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import * as argon2 from 'argon2';
import { toDataURL } from 'qrcode';
import { Editor, Staff, text } from './auth';
import { all, run } from './db';
import { newSecret, useCode } from './totp';

const me = async (id: string) => (await all('SELECT email, password_hash, totp_secret, totp_enabled FROM users WHERE id = ?', [id]))[0];

@Controller('api/v1/auth/2fa') @UseGuards(Staff, Editor)
export class TwoFactorController {
  @Get()
  async status(@Req() req: any) {
    return { enabled: !!(await me(req.user.id)).totp_enabled };
  }

  @Post('setup') @HttpCode(200)
  async setup(@Req() req: any) {
    const u = await me(req.user.id);
    if (u.totp_enabled) throw new ForbiddenException('Two-factor sign-in is already on');
    const secret = newSecret();
    await run('UPDATE users SET totp_secret = ? WHERE id = ?', [secret, req.user.id]);
    const uri = `otpauth://totp/${encodeURIComponent(`VANTAGE:${u.email}`)}?secret=${secret}&issuer=VANTAGE`;
    return { secret, qr: await toDataURL(uri) };
  }

  // Turned on only after the app proves it has the secret.
  @Post('enable') @HttpCode(204) @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async enable(@Body() b: any, @Req() req: any) {
    const u = await me(req.user.id);
    if (!u.totp_secret || !(await useCode(req.user.id, u.totp_secret, b?.code))) throw new BadRequestException('That code is not correct');
    await run('UPDATE users SET totp_enabled = 1 WHERE id = ?', [req.user.id]);
  }

  @Post('disable') @HttpCode(204) @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async disable(@Body() b: any, @Req() req: any) {
    const u = await me(req.user.id);
    if (!u.totp_enabled || !(await argon2.verify(u.password_hash, text(b?.password, 1, 200))) || !(await useCode(req.user.id, u.totp_secret, b?.code)))
      throw new BadRequestException('Password or code is not correct');
    await run('UPDATE users SET totp_enabled = 0, totp_secret = NULL WHERE id = ?', [req.user.id]);
  }
}
