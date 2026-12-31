import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    setupFiles: ['./test/database.setup.ts'],
    root: './',
    include: ['**/*.e2e-spec.ts'],
  },
});
