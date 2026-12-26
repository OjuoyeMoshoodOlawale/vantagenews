import { BadRequestException, Body, Controller, Delete, HttpCode, Get, NotFoundException, Param, Put, Req, UseGuards } from '@nestjs/common';
import { Staff, isEditor } from './auth';
import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { all, run } from './db';

// Admins see every photo; journalists see their own.
@Controller('api/v1/media') @UseGuards(Staff)
export class MediaController {
  @Get()
  list(@Req() req: any) {
    return all('SELECT m.name, m.alt, m.credit, u.full_name uploader FROM media m JOIN users u ON u.id = m.uploader_id WHERE ? OR m.uploader_id = ? ORDER BY m.created_at DESC, m.name LIMIT 100',
      [isEditor(req.user), req.user.id]);
  }

  @Put(':name')
  async describe(@Param('name') name: string, @Body() b: any, @Req() req: any) {
    const field = (v: unknown, max: number) => {
      if (typeof v !== 'string' || v.length > max) throw new BadRequestException('Text is too long');
      return v.trim();
    };
    const r = await run('UPDATE media SET alt = ?, credit = ? WHERE name = ? AND (? OR uploader_id = ?)',
      [field(b?.alt, 200), field(b?.credit, 100), name, isEditor(req.user), req.user.id]);
    if (!r.affectedRows) throw new NotFoundException();
    return { name };
  }

  // Only unused photos can be removed, so published pages never lose an image.
  @Delete(':name') @HttpCode(204)
  async remove(@Param('name') name: string, @Req() req: any) {
    const [m] = await all('SELECT name FROM media WHERE name = ? AND (? OR uploader_id = ?)', [name, isEditor(req.user), req.user.id]);
    if (!m) throw new NotFoundException();
    const used = await all('SELECT 1 FROM articles WHERE image = ? OR body LIKE ? UNION SELECT 1 FROM ads WHERE image = ?', [m.name, `%(${m.name})%`, m.name]);
    if (used.length) throw new BadRequestException('This photo is used by an article or advert');
    await run('DELETE FROM media WHERE name = ?', [m.name]);
    if (!m.name.startsWith('demo-')) await unlink(join(__dirname, '../public/img', m.name)).catch(() => {});
  }
}
