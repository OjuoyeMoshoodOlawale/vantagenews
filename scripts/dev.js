// Terminal 1: `npm run dev`. It rebuilds and restarts after every `git pull`.
const { spawn, spawnSync } = require('node:child_process');
const { join } = require('node:path');
const cwd = join(__dirname, '../apps/api');
const tsc = require.resolve('typescript/bin/tsc');
if (spawnSync(process.execPath, [tsc], { cwd, stdio: 'inherit' }).status) process.exit(1);
spawn(process.execPath, [tsc, '--watch', '--preserveWatchOutput'], { cwd, stdio: 'inherit' });
spawn(process.execPath, ['--watch', 'dist/main.js'], { cwd, stdio: 'inherit' });
