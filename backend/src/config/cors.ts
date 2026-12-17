const DEVELOPMENT_ORIGINS = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

export function getAllowedOrigins(environment: NodeJS.ProcessEnv = process.env) {
  const configuredOrigins = environment.CORS_ORIGINS?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (!configuredOrigins?.length) {
    if (environment.NODE_ENV === 'production') {
      throw new Error('CORS_ORIGINS must list the production frontend origin.');
    }
    return DEVELOPMENT_ORIGINS;
  }

  for (const origin of configuredOrigins) {
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error(`CORS_ORIGINS contains an invalid origin: ${origin}`);
    }

    if (
      !['http:', 'https:'].includes(parsed.protocol) ||
      parsed.origin !== origin ||
      parsed.username ||
      parsed.password
    ) {
      throw new Error(`CORS_ORIGINS must contain origins only: ${origin}`);
    }
  }

  return [...new Set(configuredOrigins)];
}
