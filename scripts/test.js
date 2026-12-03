import { readdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

await esbuild.build({
  absWorkingDir: root,
  entryPoints: ['src/server/testing.js'],
  bundle: true,
  format: 'esm',
  platform: 'node',
  packages: 'external',
  outfile: 'dist/test-app.js',
  jsx: 'automatic',
  sourcemap: true,
  target: 'node20',
});

const tests = (await readdir(path.join(root, 'test')))
  .filter((name) => name.endsWith('.test.js'))
  .sort()
  .map((name) => path.join('test', name));

const child = spawn(process.execPath, ['--test', ...tests], {
  cwd: root,
  stdio: 'inherit',
});

const code = await new Promise((resolve, reject) => {
  child.on('error', reject);
  child.on('exit', (exitCode) => resolve(exitCode ?? 1));
});

process.exit(code);
