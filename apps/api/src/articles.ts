import { BadRequestException, Body, ConflictException, Controller, Get, HttpCode, NotFoundException, Param, ParseIntPipe, Post, Put, Req, UseGuards } from '@nestjs/common';
import { Editor, Staff, isEditor, text } from './auth';
import { all, run } from './db';
import { sectionNames } from './sections';
import { render } from './format';
import { parseTags, saveTags } from './tags';

const fields = async (b: any) => {
  if (!(await sectionNames()).includes(b?.desk)) throw new BadRequestException('Unknown section');
  return [text(b.headline, 10, 255).trim(), b.desk, text(b.body, 50, 50_000)];
};
// Only a photo from the library can be attached, and journalists only their own.
const photo = async (v: unknown, user: any) => {
  if (v === undefined || v === null || v === '') return null;
  const found = typeof v === 'string' && (await all('SELECT 1 FROM media WHERE name = ? AND (? OR uploader_id = ?)', [v, isEditor(user), user.id])).length;
  if (!found) throw new BadRequestException('Invalid image');
  return v as string;
};
const unique = (e: any): never => {
  if (e.code === 'ER_DUP_ENTRY') throw new ConflictException('An article already has that headline');
  throw e;
};

@Controller('api/v1/articles') @UseGuards(Staff)
export class ArticlesController {
  // Same renderer as the public page, so the preview cannot drift from what readers see.
  @Post('preview') @HttpCode(200)
  preview(@Body() b: any) {
    return { html: render(typeof b?.body === 'string' ? b.body.slice(0, 50_000) : '') };
  }

  @Get('mine')
  mine(@Req() req: any) {
    return all(`SELECT a.id, a.headline, a.desk, a.body, a.image, a.status, a.review_note, (SELECT GROUP_CONCAT(tag ORDER BY tag SEPARATOR ', ') FROM article_tags t WHERE t.article_id = a.id) tags FROM articles a WHERE a.author_id = ? ORDER BY a.id DESC`, [req.user.id]);
  }

  @Post()
  async create(@Body() b: any, @Req() req: any) {
    // Admins are the editors, so their own posts go live at once.
    const tags = parseTags(b?.tags); // validated before anything is saved
    const live = isEditor(req.user);
    const status = live ? 'PUBLISHED' : 'SUBMITTED';
    const r = await run(`INSERT INTO articles (author_id, headline, desk, body, image, status, reviewed_by, reviewed_at) VALUES (?,?,?,?,?,?,?, IF(?, now(), NULL))`,
      [req.user.id, ...(await fields(b)), (await photo(b.image, req.user)), status, live ? req.user.id : null, live]).catch(unique);
    await saveTags(r.insertId, tags);
    return { id: r.insertId, status };
  }

  // Admins can edit published articles. Authors can change only their returned ones.
  @Put(':id')
  async resubmit(@Param('id', ParseIntPipe) id: number, @Body() b: any, @Req() req: any) {
    const tags = parseTags(b?.tags);
    if (isEditor(req.user)) {
      const e = await run(`UPDATE articles SET headline = ?, desk = ?, body = ?, image = COALESCE(?, image) WHERE id = ? AND status = 'PUBLISHED'`,
        [...(await fields(b)), (await photo(b.image, req.user)), id]).catch(unique);
      if (e.affectedRows) {
        await saveTags(id, tags);
        return { id, status: 'PUBLISHED' };
      }
    }
    const r = await run(`UPDATE articles SET headline = ?, desk = ?, body = ?, image = COALESCE(?, image), status = 'SUBMITTED' WHERE id = ? AND author_id = ? AND status = 'RETURNED'`,
      [...(await fields(b)), (await photo(b.image, req.user)), id, req.user.id]).catch(unique);
    if (!r.affectedRows) throw new NotFoundException();
    await saveTags(id, tags);
    return { id, status: 'SUBMITTED' };
  }

  @Get('all') @UseGuards(Editor)
  every() {
    return all(`SELECT a.id, a.headline, a.desk, a.body, a.image, a.status, u.full_name author, (SELECT GROUP_CONCAT(tag ORDER BY tag SEPARATOR ', ') FROM article_tags t WHERE t.article_id = a.id) tags FROM articles a JOIN users u ON u.id = a.author_id ORDER BY a.id DESC LIMIT 200`);
  }

  @Get('submitted') @UseGuards(Editor)
  submitted() {
    return all(`SELECT a.id, a.headline, a.desk, a.body, a.image, a.status, a.review_note, u.full_name author, e.full_name editor
      FROM articles a JOIN users u ON u.id = a.author_id LEFT JOIN users e ON e.id = a.claimed_by
      WHERE a.status IN ('SUBMITTED','RETURNED') ORDER BY a.id`);
  }

  @Post(':id/:action') @HttpCode(200) @UseGuards(Editor)
  async review(@Param('id', ParseIntPipe) id: number, @Param('action') action: string, @Body() b: any, @Req() req: any) {
    // A claim tells other editors who is reading; it does not lock the article.
    if (action === 'claim') {
      const c = await run(`UPDATE articles SET claimed_by = ? WHERE id = ? AND status = 'SUBMITTED' AND (claimed_by IS NULL OR claimed_by = ?)`, [req.user.id, id, req.user.id]);
      if (!c.affectedRows) throw new ConflictException('Another editor claimed this, or it is no longer waiting');
      return { id, status: 'SUBMITTED' };
    }
    if (action !== 'publish' && action !== 'return') throw new NotFoundException();
    const status = action === 'publish' ? 'PUBLISHED' : 'RETURNED';
    const note = action === 'return' ? text(b?.note, 3, 500) : null;
    const r = await run(`UPDATE articles SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = now() WHERE id = ? AND status = 'SUBMITTED'`, [status, note, req.user.id, id]);
    if (!r.affectedRows) throw new NotFoundException();
    return { id, status };
  }
}
