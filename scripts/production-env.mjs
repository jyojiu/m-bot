import { existsSync } from 'node:fs';
import { isAbsolute } from 'node:path';

export class ProductionConfigError extends Error {
  name = 'ProductionConfigError';
}

// Report names and expected formats, never echo sensitive values.
export function validateProductionEnv(env) {
  const fail = (message) => { throw new ProductionConfigError(message); };
  for (const name of ['DISCORD_TOKEN', 'DISCORD_CLIENT_ID', 'DISCORD_GUILD_ID', 'DATABASE_URL', 'REDIS_URL']) {
    if (!env[name]?.trim()) fail(`${name} is required.`);
  }
  for (const name of ['DISCORD_CLIENT_ID', 'DISCORD_GUILD_ID']) {
    if (!/^\d{17,20}$/.test(env[name])) fail(`${name} must be a Discord snowflake.`);
  }
  const url = (name) => {
    try { return new URL(env[name]); } catch { fail(`${name} must be a valid URL.`); }
  };
  const db = url('DATABASE_URL');
  if (!['postgres:', 'postgresql:'].includes(db.protocol) || !db.hostname || !db.username || !db.password || db.pathname.length < 2) {
    fail('DATABASE_URL must identify an authenticated PostgreSQL database.');
  }
  // Aiven uses its own CA for PostgreSQL. Require encrypted, verified transport.
  if (!['require', 'verify-ca', 'verify-full'].includes(db.searchParams.get('sslmode'))) fail('DATABASE_URL must require TLS.');
  if (db.searchParams.has('sslaccept') || db.searchParams.has('uselibpqcompat')) fail('Remove custom TLS bypass/compatibility parameters from DATABASE_URL.');
  if (!env.DATABASE_CA_FILE || !isAbsolute(env.DATABASE_CA_FILE) || !existsSync(env.DATABASE_CA_FILE)) {
    fail('DATABASE_CA_FILE must point to the downloaded PostgreSQL CA certificate (absolute path).');
  }
  const redis = url('REDIS_URL');
  if (!['rediss:', 'valkeys:'].includes(redis.protocol) || !redis.hostname || !redis.password) fail('REDIS_URL must be a secure, authenticated rediss:// or valkeys:// URL.');
  if (env.NODE_TLS_REJECT_UNAUTHORIZED === '0') fail('TLS certificate verification must remain enabled.');
  const version = Number(env.AI_ENCRYPTION_CURRENT_VERSION);
  if (!Number.isSafeInteger(version) || version < 1) fail('AI_ENCRYPTION_CURRENT_VERSION must be a positive integer.');
  const current = `AI_ENCRYPTION_KEY_V${version}`;
  if (!env[current]) fail(`${current} is required.`);
  for (const [name, value] of Object.entries(env)) {
    if (!/^AI_ENCRYPTION_KEY_V[1-9]\d*$/.test(name) || !value) continue;
    const key = Buffer.from(value, 'base64');
    if (key.length !== 32 || key.toString('base64') !== value) fail(`${name} must be a 32-byte Base64 key.`);
  }
}
