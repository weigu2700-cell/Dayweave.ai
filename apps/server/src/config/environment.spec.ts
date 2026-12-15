import { environmentSchema } from './environment.js';

describe('Server environment', () => {
  it('uses defaults for missing variables', () => {
    expect(environmentSchema.parse({})).toEqual({
      NODE_ENV: 'development',
      PORT: 4000,
      HOST: '0.0.0.0',
    });
  });

  it.each([1, 65535])(
    'parses port %i and ignores unrelated variables',
    (port) => {
      const input = {
        NODE_ENV: 'production',
        PORT: String(port),
        HOST: '127.0.0.1',
        OTHER: 'ignored',
      };
      expect(environmentSchema.parse(input)).toEqual({
        NODE_ENV: 'production',
        PORT: port,
        HOST: '127.0.0.1',
      });
    },
  );

  it.each(['', 'abc', '1.5', '1e3', '0', '65536'])(
    'rejects PORT=%j',
    (PORT) => {
      expect(environmentSchema.safeParse({ PORT }).success).toBe(false);
    },
  );

  it.each([{ NODE_ENV: 'staging' }, { HOST: '' }, { HOST: '   ' }])(
    'rejects %j',
    (input) => {
      expect(environmentSchema.safeParse(input).success).toBe(false);
    },
  );
});
