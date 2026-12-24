import { BadRequestException, Controller, Post, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import sharp from 'sharp';
import { Staff } from './auth';
import { run } from './db';

export const IMAGE_DIR = join(__dirname, '../public/img');

@Controller('api/v1/uploads') @UseGuards(Staff)
export class UploadsController {
  // Every upload is re-encoded: this rejects non-images and drops metadata such as GPS position.
  // Files get a new random name and are never overwritten, so editors publish exactly what they reviewed.
  @Post() @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 } }))
  async upload(@UploadedFile() file: any, @Req() req: any) {
    if (!file) throw new BadRequestException('Choose a photo');
    const name = `${randomBytes(16).toString('hex')}.jpg`;
    try {
      const meta = await sharp(file.buffer).metadata();
      if (!['jpeg', 'png', 'webp'].includes(meta.format ?? '')) throw new Error('format');
      await sharp(file.buffer).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
        .flatten({ background: '#fff' }).jpeg({ quality: 80 }).toFile(join(IMAGE_DIR, name));
    } catch {
      throw new BadRequestException('Upload a JPEG, PNG or WebP image');
    }
    await run('INSERT INTO media (name, uploader_id) VALUES (?,?)', [name, req.user.id]);
    return { image: name };
  }
}
