import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, HttpCode, NotFoundException, Param, ParseIntPipe, Post, Put, Req, UseGuards } from '@nestjs/common';
import { Admin, Staff, text } from './auth';
import { all, run } from './db';

const DESKS = ['Business', 'Politics', 'Investigations', 'Metro'];
const fields = (b: any) => {
  if (!DESKS.includes(b?.desk)) throw new BadRequestException('Unknown desk');
  return [text(b.headline, 10, 255).trim(), b.desk, text(b.body, 50, 50_000)];
};
const unique = (e: any): never => {
  if (e.code === 'ER_DUP_ENTRY') throw new ConflictException('An article already has that headline');
  throw e;
};

@Controller('api/v1/articles') @UseGuards(Staff)
export class ArticlesController {
  @Get('mine')
  mine(@Req() req: any) {
    return all('SELECT id, headline, desk, body, status, review_note FROM articles WHERE author_id = ? ORDER BY id DESC', [req.user.id]);
  }

  @Post()
  async create(@Body() b: any, @Req() req: any) {
    const r = await run(`INSERT INTO articles (author_id, headline, desk, body, status) VALUES (?,?,?,?,'SUBMITTED')`, [req.user.id, ...fields(b)]).catch(unique);
    return { id: r.insertId, status: 'SUBMITTED' };
  }

  // Only the author can change an article, and only after it was returned.
  @Put(':id')
  async resubmit(@Param('id', ParseIntPipe) id: number, @Body() b: any, @Req() req: any) {
    const r = await run(`UPDATE articles SET headline = ?, desk = ?, body = ?, status = 'SUBMITTED' WHERE id = ? AND author_id = ? AND status = 'RETURNED'`,
      [...fields(b), id, req.user.id]).catch(unique);
    if (!r.affectedRows) throw new NotFoundException();
    return { id, status: 'SUBMITTED' };
  }

  @Get('submitted') @UseGuards(Admin)
  submitted() {
    return all(`SELECT a.id, a.headline, a.desk, a.body, u.full_name author FROM articles a JOIN users u ON u.id = a.author_id WHERE a.status = 'SUBMITTED' ORDER BY a.id`);
  }

  @Post(':id/:action') @HttpCode(200) @UseGuards(Admin)
  async review(@Param('id', ParseIntPipe) id: number, @Param('action') action: string, @Body() b: any, @Req() req: any) {
    if (action !== 'publish' && action !== 'return') throw new NotFoundException();
    const status = action === 'publish' ? 'PUBLISHED' : 'RETURNED';
    const note = action === 'return' ? text(b?.note, 3, 500) : null;
    const [a] = await all('SELECT author_id FROM articles WHERE id = ?', [id]);
    if (a?.author_id === req.user.id) throw new ForbiddenException('You cannot review your own article');
    const r = await run(`UPDATE articles SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = now() WHERE id = ? AND status = 'SUBMITTED'`, [status, note, req.user.id, id]);
    if (!r.affectedRows) throw new NotFoundException();
    return { id, status };
  }
}
