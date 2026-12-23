import 'reflect-metadata';
import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, HttpCode, Module, NotFoundException, Param, ParseUUIDPipe, Post, Query, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Throttle, ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import * as argon2 from 'argon2';
import { randomBytes, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { all, db, run } from './db';
import { Admin, Staff, cookie, sha, text, token } from './auth';
import { ArticlesController } from './articles';
import { NewsController, TrackController } from './public';

@Controller('api/v1/auth')
class AuthController {
  @Post('register') @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async register(@Body() b: any) {
    const email = text(b?.email, 5, 254).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestException('Invalid email');
    const name = text(b.fullName, 2, 150).trim();
    const hash = await argon2.hash(text(b.password, 10, 200));
    // role and approval_status are never read from the request
    const id = randomUUID();
    try {
      await run('INSERT INTO users (id, email, password_hash, full_name) VALUES (?,?,?,?)', [id, email, hash, name]);
    } catch (e: any) {
      if (e.code === 'ER_DUP_ENTRY') throw new ConflictException('Email already registered');
      throw e;
    }
    return { userId: id, status: 'PENDING' };
  }

  @Post('login') @HttpCode(200) @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async login(@Body() b: any, @Res({ passthrough: true }) res: any) {
    const email = text(b?.email, 5, 254).trim().toLowerCase();
    const password = text(b.password, 1, 200);
    const u = (await all('SELECT * FROM users WHERE email = ?', [email]))[0];
    if (!u || !(await argon2.verify(u.password_hash, password))) throw new UnauthorizedException('Wrong email or password');
    if (u.approval_status !== 'APPROVED') throw new ForbiddenException('Your account is not approved');
    const t = randomBytes(32).toString('hex');
    await run('INSERT INTO user_sessions VALUES (?,?, now() + INTERVAL 8 HOUR)', [sha(t), u.id]);
    res.cookie('vn_session', t, cookie);
    return { fullName: u.full_name, role: u.role };
  }

  @Post('logout') @HttpCode(204)
  async logout(@Req() req: any, @Res({ passthrough: true }) res: any) {
    const t = token(req);
    if (t) await run('DELETE FROM user_sessions WHERE token_hash = ?', [sha(t)]);
    res.clearCookie('vn_session', cookie);
  }
}

@Controller('api/v1/admin/users') @UseGuards(Staff, Admin)
class UsersController {
  @Get('pending')
  async pending() {
    return all(`SELECT id, email, full_name, created_at FROM users WHERE approval_status = 'PENDING' ORDER BY created_at`);
  }

  @Post(':id/:action') @HttpCode(200)
  async decide(@Param('id', ParseUUIDPipe) id: string, @Param('action') action: string, @Req() req: any) {
    const status = ({ approve: 'APPROVED', reject: 'REJECTED', suspend: 'SUSPENDED' } as Record<string, string>)[action];
    if (!status) throw new NotFoundException();
    if (id.toLowerCase() === req.user.id) throw new ForbiddenException('You cannot change your own account');
    const c = await db.getConnection();
    try {
      await c.beginTransaction();
      const [r]: any = await c.query(`UPDATE users SET approval_status = ? WHERE id = ? AND role = 'journalist'`, [status, id]);
      if (!r.affectedRows) throw new NotFoundException();
      if (status !== 'APPROVED') await c.query('DELETE FROM user_sessions WHERE user_id = ?', [id]);
      await c.query('INSERT INTO audit_logs (actor_id, target_id, action) VALUES (?,?,?)', [req.user.id, id, status]);
      await c.commit();
    } catch (e) { await c.rollback(); throw e; } finally { c.release(); }
    return { id, status };
  }
}

@Controller('api/v1/admin/analytics') @UseGuards(Staff, Admin)
class AnalyticsController {
  // Tracked events only, over a rolling window. No seeded demo figures.
  @Get('summary')
  async summary(@Query('days') q = '30') {
    const days = Number(q);
    if (![7, 30, 90].includes(days)) throw new BadRequestException('days must be 7, 30 or 90');
    const since = 'created_at >= now() - INTERVAL ? DAY';
    const [t] = await all(`SELECT COALESCE(SUM(kind = 'view'), 0) views, COALESCE(SUM(kind = 'click'), 0) clicks, COALESCE(SUM(kind = 'read'), 0) \`reads\`,
      AVG(IF(kind = 'read', seconds, NULL)) average, SUM(depth >= 25) d25, SUM(depth >= 50) d50, SUM(depth >= 75) d75, SUM(depth >= 90) d90
      FROM article_events WHERE ${since}`, [days]);
    const reads = Number(t.reads);
    const [mid] = reads ? await all(`SELECT seconds FROM article_events WHERE kind = 'read' AND ${since} ORDER BY seconds LIMIT 1 OFFSET ?`, [days, Math.floor((reads - 1) / 2)]) : [];
    return {
      views: Number(t.views), clicks: Number(t.clicks), reads,
      average: reads ? Math.round(Number(t.average)) : null, median: mid?.seconds ?? null,
      depth: [t.d25, t.d50, t.d75, t.d90].map((v) => (reads ? Math.round((Number(v) / reads) * 1000) / 10 : 0)),
    };
  }

  @Get('articles')
  articles() {
    // Seeded demo figures are the starting point; tracked events add to or replace them.
    return all(`SELECT a.headline, u.full_name author, a.desk,
        CAST(a.views + COALESCE(SUM(e.kind = 'view'), 0) AS SIGNED) views,
        CAST(a.clicks + COALESCE(SUM(e.kind = 'click'), 0) AS SIGNED) clicks,
        CAST(COALESCE(AVG(IF(e.kind = 'read', e.seconds, NULL)), a.avg_read_seconds) AS SIGNED) seconds,
        CAST(COALESCE(AVG(IF(e.kind = 'read', e.depth >= 90, NULL)) * 100, a.completion_pct) AS SIGNED) completion
      FROM articles a JOIN users u ON u.id = a.author_id LEFT JOIN article_events e ON e.article_id = a.id
      WHERE a.status = 'PUBLISHED' GROUP BY a.id, u.full_name ORDER BY views DESC LIMIT 50`);
  }
}

// The dashboard is internal: approved admins only.
@Controller('cms')
class CmsController {
  @Get('analytics') @UseGuards(Staff, Admin)
  analytics(@Res() res: any) { res.sendFile(join(__dirname, '../../cms-web/analytics.html')); }
}

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }])],
  controllers: [AuthController, UsersController, AnalyticsController, CmsController, ArticlesController, NewsController, TrackController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
