import { BadRequestException, CanActivate, ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { all } from './db';

export const sha = (t: string) => createHash('sha256').update(t).digest('hex');
export const token = (req: any) => /(?:^|;\s*)vn_session=([a-f0-9]{64})/.exec(req.headers.cookie ?? '')?.[1];
export const cookie = { httpOnly: true, sameSite: 'strict' as const, secure: process.env.NODE_ENV === 'production', path: '/' };
export const text = (v: unknown, min: number, max: number) => {
  if (typeof v !== 'string' || v.trim().length < min || v.length > max) throw new BadRequestException('Invalid input');
  return v;
};

// Reads the user on every request, so suspension takes effect immediately.
export class Staff implements CanActivate {
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const t = token(req);
    const rows = t ? await all(
      `SELECT u.id, u.full_name, u.role, u.approval_status FROM user_sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > now()`, [sha(t)]) : [];
    if (!rows[0]) throw new UnauthorizedException();
    if (rows[0].approval_status !== 'APPROVED') throw new ForbiddenException();
    req.user = rows[0];
    return true;
  }
}
export class Admin implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    if (ctx.switchToHttp().getRequest().user?.role !== 'admin') throw new ForbiddenException();
    return true;
  }
}

