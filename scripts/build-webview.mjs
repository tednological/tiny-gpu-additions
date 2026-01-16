import { build, context } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const buildOptions = {
  entryPoints: {
    webview: path.join(root, 'webview', 'index.tsx'),
  },
  bundle: true,
  outdir: path.join(root, 'dist'),
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  sourcemap: true,
  loader: {
    '.css': 'css',
  },
  define: {
    'process.env.NODE_ENV': '"production"',
  },
};

const isWatch = process.argv.includes('--watch');

if (isWatch) {
  const ctx = await context(buildOptions);
  await ctx.watch();
  console.log('Watching webview assets...');
} else {
  await build(buildOptions);
}
