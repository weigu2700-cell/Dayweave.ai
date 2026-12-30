import { environmentSchema } from './environment.js';

describe('Server environment', () => {
  const DATABASE_URL = 'postgresql://localhost/dayweave_test';

  it('passes the validated URL to pg without surrounding whitespace', () => {
    expect(
      environmentSchema.shape.DATABASE_URL.parse(` ${DATABASE_URL} `),
    ).toBe(DATABASE_URL);
  });

  it.each([
    { HOST: '0.0.0.0' },
    { NODE_ENV: 'production' },
    { DATABASE_URL: 'postgresql://dayweave_dev@remote:55432/dayweave_dev' },
  ])('rejects unsafe local login configuration %j', (override) => {
    const local = {
      HOST: '127.0.0.1',
      LOCAL_AUTH: 'true',
      DATABASE_URL: 'postgresql://dayweave_dev@127.0.0.1:55432/dayweave_dev',
    };
    expect(environmentSchema.safeParse(local).success).toBe(true);
    const unsafe = environmentSchema.safeParse({ ...local, ...override });
    expect(unsafe.success).toBe(false);
  });

  it('uses defaults for missing variables', () => {
    expect(environmentSchema.parse({ DATABASE_URL })).toEqual({
      DATABASE_URL,
      NODE_ENV: 'development',
      PORT: 4000,
      HOST: '0.0.0.0',
      LOG_LEVEL: 'info',
    });
  });

  it.each([1, 65535])(
    'parses port %i and ignores unrelated variables',
    (port) => {
      const input = {
        DATABASE_URL,
        NODE_ENV: 'production',
        PORT: String(port),
        HOST: '127.0.0.1',
        LOG_LEVEL: 'warn',
        OTHER: 'ignored',
      };
      expect(environmentSchema.parse(input)).toEqual({
        DATABASE_URL,
        NODE_ENV: 'production',
        PORT: port,
        HOST: '127.0.0.1',
        LOG_LEVEL: 'warn',
      });
    },
  );

  it.each(['', 'abc', '1.5', '1e3', '0', '65536'])(
    'rejects PORT=%j',
    (PORT) => {
      expect(environmentSchema.shape.PORT.safeParse(PORT).success).toBe(false);
    },
  );

  it.each([
    '*',
    'https://*.example.org',
    'ftp://example.org',
    'https://user@example.org',
    'https://example.org/path',
    'https://example.org?q',
    'null',
    'https://example.org,',
  ])('rejects CORS_ORIGINS=%j', (CORS_ORIGINS) => {
    expect(
      environmentSchema.shape.CORS_ORIGINS.safeParse(CORS_ORIGINS).success,
    ).toBe(false);
  });

  it('keeps explicit CORS disablement distinct from missing configuration', () => {
    expect(environmentSchema.shape.CORS_ORIGINS.parse('')).toEqual([]);
  });

  it.each([
    { DATABASE_URL: undefined },
    { DATABASE_URL: '' },
    { DATABASE_URL: 'https://localhost/db' },
    { DATABASE_URL: 'postgres:///db' },
    { DATABASE_URL: 'postgres://localhost/' },
    { NODE_ENV: 'staging' },
    { HOST: '' },
    { HOST: '   ' },
    { LOG_LEVEL: '' },
    { LOG_LEVEL: 'verbose' },
  ])('rejects %j', (input) => {
    expect(
      environmentSchema.safeParse({ DATABASE_URL, ...input }).success,
    ).toBe(false);
  });
});
