/**
 * Bundles the server with esbuild.
 *
 * The shared content schema lives in the app (`../src/domain/content`) and is the single
 * source of truth for content shape. esbuild inlines those files, while every npm package
 * stays external and is loaded from `server/node_modules` at runtime, so the app and the
 * server always validate content with the same rules and one copy of zod.
 *
 *   node build.mjs           production build into dist/
 *   node build.mjs --watch   rebuild on change and restart the server
 */
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';

import * as esbuild from 'esbuild';

const watch = process.argv.includes('--watch');

rmSync('dist', { recursive: true, force: true });

/** @type {import('esbuild').BuildOptions} */
const options = {
  entryPoints: { index: 'src/index.ts', cli: 'src/cli.ts' },
  outdir: 'dist',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  sourcemap: true,
  packages: 'external',
  logLevel: 'info',
  legalComments: 'none',
};

if (!watch) {
  await esbuild.build(options);
} else {
  let child;
  const restart = {
    name: 'restart',
    setup(build) {
      build.onEnd((result) => {
        if (result.errors.length) return;
        child?.kill();
        child = spawn(process.execPath, ['--enable-source-maps', 'dist/index.js'], { stdio: 'inherit' });
      });
    },
  };
  const ctx = await esbuild.context({ ...options, plugins: [restart] });
  await ctx.watch();
}
