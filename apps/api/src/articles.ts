import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, OnModuleDestroy, OnModuleInit, ParseIntPipe, Post, Put, Req, UseGuards } from '@nestjs/common';
import { Editor, Staff, isEditor, text } from './auth';
import { all, run } from './db';
import { sectionNames } from './sections';
import { render } from './format';
import { parseTags, saveTags } from './tags';

// Drafts may be unfinished; anything going to an editor or reader may not.
const fields = async (b: any, draft = false) => {
  if (!(await sectionNames()).includes(b?.desk)) throw new BadRequestException('Unknown section');
  if (draft && (typeof b.body !== 'string' || b.body.length > 100_000)) throw new BadRequestException('Invalid input');
  return [text(b.headline, draft ? 3 : 10, 255).trim(), b.desk, draft ? b.body : text(b.body, 50, 100_000)];
};

// What saving should do: keep as draft, send to review, or (editors) go live now or later.
const plan = (b: any, user: any) => {
  if (b?.draft === true) return { status: 'DRAFT', at: null };
  if (!b?.publishAt) return { status: isEditor(user) ? 'PUBLISHED' : 'SUBMITTED', at: null };
  if (!isEditor(user)) throw new ForbiddenException('Only editors can schedule');
  const at = Date.parse(String(b.publishAt));
  if (!(at > Date.now() && at < Date.now() + 366 * 86_400_000)) throw new BadRequestException('Choose a time in the next year');
  return { status: 'SCHEDULED', at: Math.floor(at / 1000) };
};

// FROM_UNIXTIME and now() share the database time zone, whatever zone Node runs in.
export const publishDue = () => run(`UPDATE articles SET status = 'PUBLISHED', reviewed_at = publish_at WHERE status = 'SCHEDULED' AND publish_at <= now()`);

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
export class ArticlesController implements OnModuleInit, OnModuleDestroy {
  // Same renderer as the public page, so the preview cannot drift from what readers see.
  @Post('preview') @HttpCode(200)
  preview(@Body() b: any) {
    return { html: render(typeof b?.body === 'string' ? b.body.slice(0, 100_000) : '') };
  }

  @Get('mine')
  mine(@Req() req: any) {
    return all(`SELECT a.id, a.headline, a.desk, a.body, a.image, a.status, a.review_note, UNIX_TIMESTAMP(a.publish_at) due, (SELECT GROUP_CONCAT(tag ORDER BY tag SEPARATOR ', ') FROM article_tags t WHERE t.article_id = a.id) tags FROM articles a WHERE a.author_id = ? ORDER BY a.id DESC`, [req.user.id]);
  }

  private timer?: NodeJS.Timeout;
  onModuleInit() {
    this.timer = setInterval(() => void publishDue().catch((e) => console.error('Scheduling failed:', e.message)), 30_000);
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }

  @Post()
  async create(@Body() b: any, @Req() req: any) {
    const tags = parseTags(b?.tags); // validated before anything is saved
    const { status, at } = plan(b, req.user);
    const reviewed = status === 'PUBLISHED' || status === 'SCHEDULED';
    const r = await run(`INSERT INTO articles (author_id, headline, desk, body, image, status, publish_at, reviewed_by, reviewed_at) VALUES (?,?,?,?,?,?, FROM_UNIXTIME(?), ?, IF(?, now(), NULL))`,
      [req.user.id, ...(await fields(b, status === 'DRAFT')), await photo(b.image, req.user), status, at, reviewed ? req.user.id : null, reviewed]).catch(unique);
    await saveTags(r.insertId, tags);
    return { id: r.insertId, status };
  }

  // Editors can edit live and scheduled articles. Authors can edit their own drafts and returned ones.
  @Put(':id')
  async update(@Param('id', ParseIntPipe) id: number, @Body() b: any, @Req() req: any) {
    const tags = parseTags(b?.tags);
    const [a] = await all('SELECT author_id, status FROM articles WHERE id = ?', [id]);
    const own = a?.author_id === req.user.id && ['DRAFT', 'RETURNED', 'SUBMITTED'].includes(a.status);
    const live = isEditor(req.user) && ['PUBLISHED', 'HIDDEN'].includes(a?.status);
    const scheduled = isEditor(req.user) && a?.status === 'SCHEDULED';
    if (!own && !live && !scheduled) throw new NotFoundException();
    // A live article stays live, with its original date.
    const { status, at } = live ? { status: a.status, at: null } : plan(b, req.user);
    const content = [...(await fields(b, status === 'DRAFT')), await photo(b.image, req.user)];
    const publishing = !live && (status === 'PUBLISHED' || status === 'SCHEDULED');
    await run(`UPDATE articles SET revision = revision + 1, claimed_by = NULL, headline = ?, desk = ?, body = ?, image = COALESCE(?, image), status = ?, publish_at = COALESCE(FROM_UNIXTIME(?), publish_at),
      reviewed_by = IF(?, ?, reviewed_by), reviewed_at = IF(?, now(), reviewed_at) WHERE id = ? AND status = ?`,
      [...content, status, at, publishing, req.user.id, publishing, id, a.status]).catch(unique);
    await saveTags(id, tags);
    return { id, status };
  }

  @Delete(':id') @HttpCode(204)
  async discard(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    const r = await run(`DELETE FROM articles WHERE id = ? AND author_id = ? AND status = 'DRAFT'`, [id, req.user.id]);
    if (!r.affectedRows) throw new NotFoundException();
  }

  @Get('all') @UseGuards(Editor)
  every(@Req() req: any) {
    return all(`SELECT a.id, a.headline, a.desk, a.body, a.image, a.status, UNIX_TIMESTAMP(a.publish_at) due, u.full_name author, (SELECT GROUP_CONCAT(tag ORDER BY tag SEPARATOR ', ') FROM article_tags t WHERE t.article_id = a.id) tags FROM articles a JOIN users u ON u.id = a.author_id WHERE a.status <> 'DRAFT' OR a.author_id = ? ORDER BY a.id DESC LIMIT 200`, [req.user.id]);
  }

  @Get('submitted') @UseGuards(Editor)
  submitted() {
    return all(`SELECT a.id, a.revision, a.headline, a.desk, a.body, a.image, a.status, a.review_note, u.full_name author, e.full_name editor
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
    // Taking a story down or removing it always records who did it and why.
    if (action === 'hide' || action === 'restore' || action === 'delete') {
      if (action === 'delete' && req.user.role !== 'admin') throw new ForbiddenException('Only an admin can delete');
      const reason = text(b?.reason, 3, 500).trim();
      const [x] = await all('SELECT headline, status FROM articles WHERE id = ?', [id]);
      const needed = action === 'hide' ? 'PUBLISHED' : action === 'restore' ? 'HIDDEN' : null;
      if (!x || x.status === 'DRAFT' || (needed && x.status !== needed)) throw new NotFoundException();
      if (action === 'delete') await run('DELETE FROM articles WHERE id = ?', [id]);
      else await run('UPDATE articles SET status = ? WHERE id = ?', [action === 'hide' ? 'HIDDEN' : 'PUBLISHED', id]);
      await run('INSERT INTO article_log (actor_id, headline, action, reason) VALUES (?,?,?,?)', [req.user.id, x.headline, action.toUpperCase(), reason]);
      return { id };
    }
    if (action !== 'publish' && action !== 'return') throw new NotFoundException();
    if (b?.revision !== undefined) {
      const [v] = await all('SELECT revision FROM articles WHERE id = ?', [id]);
      if (v && v.revision !== b.revision) throw new ConflictException('The author changed this article. Reload and read it again.');
    }
    const status = action === 'publish' ? 'PUBLISHED' : 'RETURNED';
    const note = action === 'return' ? text(b?.note, 3, 500) : null;
    const r = await run(`UPDATE articles SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = now() WHERE id = ? AND status = 'SUBMITTED'`, [status, note, req.user.id, id]);
    if (!r.affectedRows) throw new NotFoundException();
    return { id, status };
  }
}
