import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

// Never inherit a development or production connection string in E2E.
const envFile = new URL('../../../infra/postgres/.env', import.meta.url);
const password =
  process.env.POSTGRES_TEST_PASSWORD ??
  parseEnv(readFileSync(envFile, 'utf8')).POSTGRES_TEST_PASSWORD;

if (!password) {
  throw new Error('缺少 POSTGRES_TEST_PASSWORD');
}

process.env.DATABASE_URL = `postgresql://dayweave_test:${encodeURIComponent(password)}@127.0.0.1:55433/dayweave_test`;
process.env.LOCAL_AUTH = 'false';
