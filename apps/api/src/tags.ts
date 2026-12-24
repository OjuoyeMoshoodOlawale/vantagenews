import { BadRequestException, Controller, Delete, Get, HttpCode, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { Editor, Staff } from './auth';
import { all, run } from './db';

// "Economy, Power Grid" -> ['Economy', 'Power Grid']. undefined means "leave tags alone".
export function parseTags(v: unknown): string[] | undefined {
  if (v === undefined) return undefined;
  if (typeof v !== 'string' || v.length > 250) throw new BadRequestException('Invalid topics');
  const seen = new Map(v.split(',').map((t) => t.trim().replace(/\s+/g, ' ')).filter(Boolean).map((t) => [t.toLowerCase(), t]));
  const tags = [...seen.values()];
  if (tags.length > 5 || tags.some((t) => !/^[\p{L}\p{N} &-]{2,40}$/u.test(t))) throw new BadRequestException('Use up to 5 topics: letters, numbers, spaces, & or -');
  return tags;
}

export async function saveTags(id: number, tags?: string[]) {
  if (!tags) return;
  await run('DELETE FROM article_tags WHERE article_id = ?', [id]);
  for (const t of tags) await run('INSERT IGNORE INTO article_tags VALUES (?,?)', [id, t]);
}

@Controller('api/v1/tags') @UseGuards(Staff, Editor)
export class TagsController {
  @Get()
  list() {
    return all('SELECT tag, COUNT(*) n FROM article_tags GROUP BY tag ORDER BY n DESC, tag LIMIT 500');
  }

  @Delete(':tag') @HttpCode(204)
  async remove(@Param('tag') tag: string) {
    if (!(await run('DELETE FROM article_tags WHERE tag = ?', [tag])).affectedRows) throw new NotFoundException();
  }
}
