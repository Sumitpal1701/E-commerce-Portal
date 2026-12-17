import { validateEnvironment } from './environment.js';

describe('validateEnvironment', () => {
  const productionEnvironment = {
    NODE_ENV: 'production',
    MONGODB_URI: 'mongodb+srv://cluster.example.com/novacart',
    JWT_ACCESS_SECRET: 'a'.repeat(40),
    JWT_REFRESH_SECRET: 'b'.repeat(40),
    CORS_ORIGINS: 'https://store.example.com',
    PORT: '5000',
  };

  it('accepts a complete production configuration', () => {
    expect(validateEnvironment(productionEnvironment)).toBe(productionEnvironment);
  });

  it('rejects missing production secrets and reused weak secrets', () => {
    expect(() => validateEnvironment({
      ...productionEnvironment,
      JWT_REFRESH_SECRET: undefined,
    })).toThrow('JWT_REFRESH_SECRET is required in production.');
    expect(() => validateEnvironment({
      ...productionEnvironment,
      JWT_REFRESH_SECRET: 'a'.repeat(40),
    })).toThrow('must be different');
    expect(() => validateEnvironment({
      ...productionEnvironment,
      JWT_ACCESS_SECRET: 'short',
    })).toThrow('at least 32 characters');
  });

  it('does not impose production requirements on development', () => {
    const development = { NODE_ENV: 'development' };
    expect(validateEnvironment(development)).toBe(development);
  });

  it('requires HTTPS origins in production', () => {
    expect(() => validateEnvironment({
      ...productionEnvironment,
      CORS_ORIGINS: 'http://store.example.com',
    })).toThrow('Production CORS_ORIGINS must use HTTPS.');
  });
});
