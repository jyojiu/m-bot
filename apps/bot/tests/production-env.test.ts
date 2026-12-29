import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { validateProductionEnv } from '../../../scripts/production-env.mjs';

const config = {
  DISCORD_TOKEN: 'test-only',
  DISCORD_CLIENT_ID: '123456789012345678',
  DISCORD_GUILD_ID: '123456789012345679',
  DATABASE_URL: 'postgresql://demo:fake@database.example:5432/defaultdb?sslmode=require',
  // The preflight verifies existence, not actual TLS connectivity.
  DATABASE_CA_FILE: fileURLToPath(import.meta.url),
  REDIS_URL: 'valkeys://default:fake@redis.example:12345',
  AI_ENCRYPTION_CURRENT_VERSION: '1',
  AI_ENCRYPTION_KEY_V1: Buffer.alloc(32, 1).toString('base64'),
};

test('production accepts an authenticated TLS configuration', () => {
  assert.doesNotThrow(() => validateProductionEnv(config));
  assert.doesNotThrow(() => validateProductionEnv({ ...config, REDIS_URL: 'rediss://default:fake@redis.example:12345' }));
});

test('production refuses incomplete or insecure configuration without echoing credentials', () => {
  for (const change of [
    { DISCORD_TOKEN: '' }, { DISCORD_GUILD_ID: 'invalid' },
    { DATABASE_URL: 'postgresql://demo:fake@database.example:5432/defaultdb?sslmode=disable' },
    { DATABASE_CA_FILE: 'relative.pem' }, { REDIS_URL: 'redis://default:fake@redis.example:12345' },
    { AI_ENCRYPTION_KEY_V1: 'fake' }, { AI_ENCRYPTION_KEY_V2: 'fake' },
    { NODE_TLS_REJECT_UNAUTHORIZED: '0' },
  ]) {
    assert.throws(() => validateProductionEnv({ ...config, ...change }), (error: Error) => {
      assert.equal(error.name, 'ProductionConfigError');
      assert.equal(error.message.includes('fake'), false);
      return true;
    });
  }
});
