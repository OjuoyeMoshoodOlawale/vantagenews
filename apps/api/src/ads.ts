import { BadRequestException, Body, Controller, Get, NotFoundException, Param, ParseIntPipe, Post, Put, Res, UseGuards } from '@nestjs/common';
import { Admin, Staff, text } from './auth';
import { all, run } from './db';

const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const RUNNING = 'active = 1 AND CURDATE() BETWEEN starts AND ends';

// One running ad for the slot, or nothing. Views count page renders, bots included.
export async function adSlot(placement: 'home' | 'article') {
  const [a] = await all(`SELECT id, title, image FROM ads WHERE placement = ? AND ${RUNNING} ORDER BY RAND() LIMIT 1`, [placement]);
  if (!a) return '';
  await run('UPDATE ads SET views = views + 1 WHERE id = ?', [a.id]);
  return `<div class="ad"><small>ADVERTISEMENT</small><a href="/ads/${a.id}" target="_blank" rel="sponsored noopener">${a.image ? `<img src="/img/${esc(a.image)}" alt="${esc(a.title)}">` : ''}<b>${esc(a.title)}</b></a></div>`;
}

@Controller('ads')
export class AdClickController {
  @Get(':id')
  async click(@Param('id', ParseIntPipe) id: number, @Res() res: any) {
    const [a] = await all(`SELECT url FROM ads WHERE id = ? AND ${RUNNING}`, [id]);
    if (!a) throw new NotFoundException();
    await run('UPDATE ads SET clicks = clicks + 1 WHERE id = ?', [id]);
    res.redirect(a.url); // only a URL an admin saved, never one from the request
  }
}

@Controller('api/v1/admin/ads') @UseGuards(Staff, Admin)
export class AdsController {
  @Get()
  list() {
    return all(`SELECT id, title, advertiser, placement, DATE_FORMAT(starts, '%Y-%m-%d') starts, DATE_FORMAT(ends, '%Y-%m-%d') ends, active, views, clicks FROM ads ORDER BY id DESC`);
  }

  @Post()
  async create(@Body() b: any) {
    let url: URL;
    try { url = new URL(text(b?.url, 8, 500)); } catch { throw new BadRequestException('Enter a full web address'); }
    if (!['http:', 'https:'].includes(url.protocol)) throw new BadRequestException('Enter a full web address');
    if (!['home', 'article'].includes(b.placement)) throw new BadRequestException('Choose a placement');
    const date = (v: unknown) => {
      if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v)) || new Date(v).toISOString().slice(0, 10) !== v) throw new BadRequestException('Enter valid dates');
      return v;
    };
    const [starts, ends] = [date(b.starts), date(b.ends)];
    if (ends < starts) throw new BadRequestException('The end date is before the start date');
    if (b.image && !(await all('SELECT 1 FROM media WHERE name = ?', [String(b.image)])).length) throw new BadRequestException('Invalid image');
    const r = await run('INSERT INTO ads (title, advertiser, url, image, placement, starts, ends) VALUES (?,?,?,?,?,?,?)',
      [text(b.title, 2, 100).trim(), text(b.advertiser, 2, 100).trim(), url.href, b.image || null, b.placement, starts, ends]);
    return { id: r.insertId };
  }

  @Put(':id')
  async toggle(@Param('id', ParseIntPipe) id: number, @Body() b: any) {
    if (typeof b?.active !== 'boolean') throw new BadRequestException('Invalid input');
    if (!(await run('UPDATE ads SET active = ? WHERE id = ?', [b.active, id])).affectedRows) throw new NotFoundException();
    return { id };
  }
}
