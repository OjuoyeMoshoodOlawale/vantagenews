import { createPool, ResultSetHeader } from 'mysql2/promise';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
try { process.loadEnvFile(join(__dirname, '../../../.env')); } catch {}
export const db = createPool({ uri: process.env.DATABASE_URL, charset: 'utf8mb4' });
export const run = async (sql: string, args: unknown[] = []) => (await db.query<ResultSetHeader>(sql, args))[0];
export const all = async (sql: string, args: unknown[] = []) => (await db.query(sql, args))[0] as any[];
export async function migrate() {
  for (const file of ['001_schema.sql', '002_review.sql', '003_events.sql', '004_email.sql', '005_lockout.sql', '006_images.sql', '007_sections.sql', '008_hubs.sql', '009_claim.sql', '010_media.sql', '011_settings.sql', '012_newsletter.sql', '013_comments.sql', '014_ads.sql', '015_roles.sql', '016_tags.sql', '017_drafts.sql', '018_two_factor.sql', '019_readers.sql', '020_history.sql', '021_moderation.sql'])
    for (const s of readFileSync(join(__dirname, '../sql', file), 'utf8').split(';'))
      // Duplicate column means the migration already ran.
      if (s.trim()) await db.query(s).catch((e) => { if (e.code !== 'ER_DUP_FIELDNAME') throw e; });
}
