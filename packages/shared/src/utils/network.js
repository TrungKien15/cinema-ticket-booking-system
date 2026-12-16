export function parseAllowedOrigins(rawOrigins = '') {
  return String(rawOrigins)
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => Boolean(origin) && origin !== '*');
}

export function buildPgConnection(databaseUrl, useSsl = false) {
  if (!useSsl) return databaseUrl;
  return {
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: false },
  };
}
