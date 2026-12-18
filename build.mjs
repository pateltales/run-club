import { build } from 'esbuild';
import fs from 'fs';

fs.mkdirSync('public/dist', { recursive: true });

await build({
  entryPoints: ['src/app.js'],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['es2020'],
  outfile: 'public/dist/app.js',
  minify: true,
  sourcemap: true,
  loader: { '.json': 'json' },
});

console.log('Built public/dist/app.js');
