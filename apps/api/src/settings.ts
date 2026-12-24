import { BadRequestException, Body, Controller, Get, OnModuleInit, Put, Res, UseGuards } from '@nestjs/common';
import { Admin, Staff, text } from './auth';
import { all, run } from './db';

// Cached because every public page needs it. Assumes one app process.
export const settings = { tagline: '', motto: '', description: '', indexable: true };
const load = async () => {
  const [s] = await all('SELECT tagline, motto, description, indexable FROM settings WHERE id = 1');
  Object.assign(settings, s, { indexable: !!s.indexable });
};
const base = () => (process.env.PUBLIC_URL ?? 'http://localhost:3000').replace(/\/$/, '');

@Controller('api/v1/admin/settings') @UseGuards(Staff, Admin)
export class SettingsController implements OnModuleInit {
  onModuleInit() {
    return load();
  }

  @Get()
  read() {
    return settings;
  }

  @Put()
  async save(@Body() b: any) {
    if (typeof b?.indexable !== 'boolean') throw new BadRequestException('Invalid input');
    await run('UPDATE settings SET tagline = ?, motto = ?, description = ?, indexable = ? WHERE id = 1',
      [text(b.tagline, 2, 120).trim(), text(b.motto, 2, 80).trim(), text(b.description, 10, 300).trim(), b.indexable]);
    await load();
    return settings;
  }
}

@Controller()
export class SeoController {
  @Get('robots.txt')
  robots(@Res() res: any) {
    res.type('text/plain').send(settings.indexable
      ? `User-agent: *\nDisallow: /api/\nDisallow: /cms/\nDisallow: /ads/\nDisallow: /news/search\nSitemap: ${base()}/sitemap.xml\n`
      : 'User-agent: *\nDisallow: /\n');
  }

  @Get('sitemap.xml')
  async sitemap(@Res() res: any) {
    const rows = settings.indexable ? await all(`SELECT id, DATE_FORMAT(reviewed_at, '%Y-%m-%d') day FROM articles WHERE status = 'PUBLISHED' ORDER BY id DESC LIMIT 5000`) : [];
    const url = (path: string, day?: string) => `<url><loc>${base().replace(/&/g, '&amp;')}${path}</loc>${day ? `<lastmod>${day}</lastmod>` : ''}</url>`;
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${url('/news')}${rows.map((a) => url(`/news/${a.id}`, a.day)).join('')}</urlset>`);
  }
}
