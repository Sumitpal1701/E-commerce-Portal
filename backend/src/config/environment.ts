import { getAllowedOrigins } from './cors.js';

export function validateEnvironment(environment: Record<string, unknown>) {
  if (environment.NODE_ENV !== 'production') {
    return environment;
  }

  const required = ['MONGODB_URI', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'];
  for (const key of required) {
    if (typeof environment[key] !== 'string' || !environment[key]) {
      throw new Error(`${key} is required in production.`);
    }
  }

  const accessSecret = environment.JWT_ACCESS_SECRET as string;
  const refreshSecret = environment.JWT_REFRESH_SECRET as string;
  if (accessSecret.length < 32 || refreshSecret.length < 32) {
    throw new Error('Production JWT secrets must each be at least 32 characters.');
  }
  if (accessSecret === refreshSecret) {
    throw new Error('Production access and refresh JWT secrets must be different.');
  }

  const mongoUri = environment.MONGODB_URI as string;
  if (!mongoUri.startsWith('mongodb://') && !mongoUri.startsWith('mongodb+srv://')) {
    throw new Error('MONGODB_URI must be a MongoDB connection string.');
  }

  const port = Number(environment.PORT ?? 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  const allowedOrigins = getAllowedOrigins(environment as NodeJS.ProcessEnv);
  if (allowedOrigins.some((origin) => !origin.startsWith('https://'))) {
    throw new Error('Production CORS_ORIGINS must use HTTPS.');
  }
  return environment;
}
