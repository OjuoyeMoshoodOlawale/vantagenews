import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Put, Req, UseGuards } from '@nestjs/common';
import { Staff } from './auth';
import { all, run } from './db';

// Admins see every photo; journalists see their own.
@Controller('api/v1/media') @UseGuards(Staff)
export class MediaController {
  @Get()
  list(@Req() req: any) {
    return all('SELECT m.name, m.alt, m.credit, u.full_name uploader FROM media m JOIN users u ON u.id = m.uploader_id WHERE ? OR m.uploader_id = ? ORDER BY m.created_at DESC, m.name LIMIT 100',
      [req.user.role === 'admin', req.user.id]);
  }

  @Put(':name')
  async describe(@Param('name') name: string, @Body() b: any, @Req() req: any) {
    const field = (v: unknown, max: number) => {
      if (typeof v !== 'string' || v.length > max) throw new BadRequestException('Text is too long');
      return v.trim();
    };
    const r = await run('UPDATE media SET alt = ?, credit = ? WHERE name = ? AND (? OR uploader_id = ?)',
      [field(b?.alt, 200), field(b?.credit, 100), name, req.user.role === 'admin', req.user.id]);
    if (!r.affectedRows) throw new NotFoundException();
    return { name };
  }
}
