import { defineConfig } from 'vitest/config';
import base from './vitest.config.e2e.js';

export default defineConfig({
  ...base,
  test: { ...base.test, include: ['test/desktop.stack.ts'], testTimeout: 120_000 },
});
