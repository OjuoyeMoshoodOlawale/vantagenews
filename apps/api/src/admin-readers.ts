import { Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Req, UseGuards } from '@nestjs/common';
import { Admin, Staff } from './auth';
import { all, run } from './db';

// For support and privacy requests (design 81-82). No passwords or reading history are exposed.
@Controller('api/v1/admin/readers') @UseGuards(Staff, Admin)
export class AdminReadersController {
  @Get()
  list() {
    return all(`SELECT r.id, r.name, r.email, r.verified_at, r.created_at, (SELECT COUNT(*) FROM saved_articles s WHERE s.reader_id = r.id) saved
      FROM readers r ORDER BY r.created_at DESC LIMIT 500`);
  }

  @Delete(':id') @HttpCode(204)
  async remove(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    const [r] = await all('SELECT email FROM readers WHERE id = ?', [id]);
    if (!r) throw new NotFoundException();
    await run('DELETE FROM subscribers WHERE email = ?', [r.email]);
    await run('DELETE FROM readers WHERE id = ?', [id]);
    // No name or email in the log, so deletion really removes them.
    await run(`INSERT INTO article_log (actor_id, headline, action, reason) VALUES (?, 'Reader account', 'DELETE', 'Removed by admin')`, [req.user.id]);
  }
}
