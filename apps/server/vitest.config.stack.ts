import { defineConfig } from 'vitest/config';
import base from './vitest.config.e2e.js';

export default defineConfig({
  ...base,
  test: { ...base.test, include: ['test/browser.stack.ts'], testTimeout: 210_000 },
});
