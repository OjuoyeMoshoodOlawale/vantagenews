import { Body, Controller, Get, HttpCode, NotFoundException, Param, ParseIntPipe, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Editor, Staff, text } from './auth';
import { all, run } from './db';

// Readers post with a name only. Nothing is shown until an admin approves it.
@Controller('api/v1/comments')
export class CommentsController {
  @Post(':article') @HttpCode(204) @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async add(@Param('article', ParseIntPipe) article: number, @Body() b: any) {
    if (b?.website) return; // hidden field that only bots fill in
    const name = text(b?.name, 2, 60).trim();
    const body = text(b?.body, 3, 1000).trim();
    const r = await run(`INSERT INTO comments (article_id, name, body) SELECT id, ?, ? FROM articles WHERE id = ? AND status = 'PUBLISHED'`, [name, body, article]);
    if (!r.affectedRows) throw new NotFoundException();
  }
}

@Controller('api/v1/admin/comments') @UseGuards(Staff, Editor)
export class ModerationController {
  @Get()
  list() {
    return all(`SELECT c.id, c.name, c.body, c.status, a.headline FROM comments c JOIN articles a ON a.id = c.article_id
      ORDER BY c.status = 'PENDING' DESC, c.id DESC LIMIT 200`);
  }

  @Post(':id/:action') @HttpCode(204)
  async decide(@Param('id', ParseIntPipe) id: number, @Param('action') action: string) {
    // Delete is permanent, for privacy requests and abuse.
    if (action === 'delete') {
      if (!(await run('DELETE FROM comments WHERE id = ?', [id])).affectedRows) throw new NotFoundException();
      return;
    }
    const status = action === 'approve' ? 'APPROVED' : action === 'reject' ? 'REJECTED' : null;
    if (!status || !(await run('UPDATE comments SET status = ? WHERE id = ?', [status, id])).affectedRows) throw new NotFoundException();
  }
}
