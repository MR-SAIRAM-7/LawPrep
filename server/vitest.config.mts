import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // The shared schema in ../src imports zod; always use the server's copy.
    alias: [
      {
        find: /^zod$/,
        replacement: path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'node_modules/zod'),
      },
    ],
  },
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
