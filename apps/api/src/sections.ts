import { BadRequestException, Body, ConflictException, Controller, Get, NotFoundException, Param, Post, Put, UseGuards } from '@nestjs/common';
import { Admin, Staff, text } from './auth';
import { all, run } from './db';

// Sections are hidden, never deleted, so their articles keep a valid section.
export const sectionNames = async (): Promise<string[]> =>
  (await all('SELECT name FROM sections WHERE visible = 1 ORDER BY position, name')).map((s) => s.name);

@Controller('api/v1/sections')
export class SectionsController {
  @Get()
  list() {
    return sectionNames();
  }

  @Get('all') @UseGuards(Staff, Admin)
  every() {
    return all('SELECT name, visible FROM sections ORDER BY position, name');
  }

  @Post() @UseGuards(Staff, Admin)
  async create(@Body() b: any) {
    const name = text(b?.name, 2, 30).trim();
    if (!/^[A-Za-z][A-Za-z ]+$/.test(name)) throw new BadRequestException('Use letters and spaces only');
    await run('INSERT INTO sections (name, position) SELECT ?, COALESCE(MAX(position), 0) + 1 FROM sections', [name]).catch((e) => {
      if (e.code === 'ER_DUP_ENTRY') throw new ConflictException('That section already exists');
      throw e;
    });
    return { name };
  }

  @Put(':name') @UseGuards(Staff, Admin)
  async update(@Param('name') name: string, @Body() b: any) {
    const r = await run('UPDATE sections SET visible = ? WHERE name = ?', [b?.visible === true, name]);
    if (!r.affectedRows) throw new NotFoundException();
    return { name, visible: b?.visible === true };
  }
}
