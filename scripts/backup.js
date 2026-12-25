// `npm run backup` writes backups/<time>/ with db.sql and the uploaded photos.
// With MySQL in Docker, set BACKUP_DOCKER to the container name.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const { join } = require('node:path');
const root = join(__dirname, '..');
try { process.loadEnvFile(join(root, '.env')); } catch {}

const url = new URL(process.env.DATABASE_URL ?? '');
const dir = join(root, 'backups', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(dir, { recursive: true });

const docker = process.env.BACKUP_DOCKER;
const args = ['--single-transaction', '--no-tablespaces', `--user=${decodeURIComponent(url.username)}`,
  ...(docker ? [] : [`--host=${url.hostname}`, `--port=${url.port || 3306}`, '--protocol=tcp']), url.pathname.slice(1)];
const env = { ...process.env, MYSQL_PWD: decodeURIComponent(url.password) }; // keeps the password off the command line
const out = fs.openSync(join(dir, 'db.sql'), 'w');
const r = docker
  ? spawnSync('docker', ['exec', '-e', 'MYSQL_PWD', docker, 'mysqldump', ...args], { env, stdio: ['ignore', out, 'inherit'] })
  : spawnSync('mysqldump', args, { env, stdio: ['ignore', out, 'inherit'] });
fs.closeSync(out);
if (r.status !== 0) {
  fs.rmSync(dir, { recursive: true, force: true });
  console.error(`Backup failed${r.error ? `: ${r.error.message}` : ''}. Is mysqldump installed, or BACKUP_DOCKER set?`);
  process.exit(1);
}
fs.cpSync(join(root, 'apps/api/public/img'), join(dir, 'img'), { recursive: true });
console.log(`Backup saved in ${dir}`);
