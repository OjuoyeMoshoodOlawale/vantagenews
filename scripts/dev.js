// Terminal 1: `npm run dev`. It rebuilds and restarts after every `git pull`.
const { spawn, spawnSync } = require('node:child_process');
const { join } = require('node:path');
const cwd = join(__dirname, '../apps/api');
// After a pull that adds a package, install it instead of failing to compile.
const { existsSync } = require('node:fs');
const installed = (name) => [cwd, join(cwd, '../..')].some((dir) => existsSync(join(dir, 'node_modules', name, 'package.json')));
const { dependencies, devDependencies } = require(join(cwd, 'package.json'));
if (!Object.keys({ ...dependencies, ...devDependencies }).every(installed)) {
  console.log('New packages found, running npm install...');
  if (spawnSync('npm install', { cwd: join(cwd, '../..'), stdio: 'inherit', shell: true }).status) process.exit(1);
}
const tsc = require.resolve('typescript/bin/tsc');
if (spawnSync(process.execPath, [tsc], { cwd, stdio: 'inherit' }).status) process.exit(1);
spawn(process.execPath, [tsc, '--watch', '--preserveWatchOutput'], { cwd, stdio: 'inherit' });
spawn(process.execPath, ['--watch', 'dist/main.js'], { cwd, stdio: 'inherit' });
