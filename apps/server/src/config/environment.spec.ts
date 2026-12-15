import { environmentSchema } from './environment.js';

describe('Server environment', () => {
  it('uses defaults for missing variables', () => {
    expect(environmentSchema.parse({})).toEqual({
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
        NODE_ENV: 'production',
        PORT: String(port),
        HOST: '127.0.0.1',
        LOG_LEVEL: 'warn',
        OTHER: 'ignored',
      };
      expect(environmentSchema.parse(input)).toEqual({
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
      expect(environmentSchema.safeParse({ PORT }).success).toBe(false);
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
    expect(environmentSchema.safeParse({ CORS_ORIGINS }).success).toBe(false);
  });

  it('keeps explicit CORS disablement distinct from missing configuration', () => {
    expect(environmentSchema.parse({ CORS_ORIGINS: '' }).CORS_ORIGINS).toEqual(
      [],
    );
  });

  it.each([
    { NODE_ENV: 'staging' },
    { HOST: '' },
    { HOST: '   ' },
    { LOG_LEVEL: '' },
    { LOG_LEVEL: 'verbose' },
  ])('rejects %j', (input) => {
    expect(environmentSchema.safeParse(input).success).toBe(false);
  });
});
