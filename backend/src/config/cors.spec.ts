import { getAllowedOrigins } from './cors.js';

describe('getAllowedOrigins', () => {
  it('uses local origins outside production when none are configured', () => {
    expect(getAllowedOrigins({ NODE_ENV: 'test' } as NodeJS.ProcessEnv)).toEqual([
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ]);
  });

  it('requires explicit origins in production', () => {
    expect(() => getAllowedOrigins({ NODE_ENV: 'production' } as NodeJS.ProcessEnv))
      .toThrow('CORS_ORIGINS must list the production frontend origin.');
  });

  it('normalizes and deduplicates configured origins', () => {
    expect(getAllowedOrigins({
      NODE_ENV: 'production',
      CORS_ORIGINS: 'https://store.example.com, https://store.example.com',
    } as NodeJS.ProcessEnv)).toEqual(['https://store.example.com']);
  });

  it('rejects wildcard, paths, and non-HTTP origins', () => {
    for (const origin of ['*', 'https://store.example.com/path', 'ftp://store.example.com']) {
      expect(() => getAllowedOrigins({
        NODE_ENV: 'production',
        CORS_ORIGINS: origin,
      } as NodeJS.ProcessEnv)).toThrow();
    }
  });
});
