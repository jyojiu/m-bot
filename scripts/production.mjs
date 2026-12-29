import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { ProductionConfigError, validateProductionEnv } from './production-env.mjs';

// Run from the workspace root regardless of the hosting panel's working directory.
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
if (existsSync('.env')) process.loadEnvFile('.env');
process.env.NODE_ENV = 'production';

try {
  validateProductionEnv(process.env);
  const mode = process.argv[2] ?? 'start';
  if (mode === 'prepare') {
    // Install build dependencies separately before this one-time release step.
    // Never migrate or register commands automatically on every process restart.
    const steps = [
      ['build'],
      ['--filter', '@m-bot/database', 'exec', 'prisma', 'migrate', 'deploy', '--config', 'prisma7.config.ts'],
      ['--filter', '@m-bot/database', 'exec', 'prisma', 'db', 'seed', '--config', 'prisma7.config.ts'],
      ['--filter', '@m-bot/bot', 'deploy:commands'],
    ];
    for (const args of steps) {
      console.log(`[Release] pnpm ${args.join(' ')}`);
      const result = spawnSync('pnpm', args, { stdio: 'inherit' });
      if (result.error || result.status !== 0) throw new ProductionConfigError('Release step failed; see the console above.');
    }
    console.log('[Release] Preparation completed. Start the bot using node scripts/production.mjs.');
  } else if (mode === 'check') {
    console.log('[Production] Configuration valid (connections not tested).');
  } else if (mode === 'start') {
    if (!existsSync('apps/bot/dist/index.js')) throw new ProductionConfigError('Build missing; run pnpm production:prepare first.');
    process.chdir('apps/bot');
    await import('../apps/bot/dist/index.js');
  } else {
    throw new ProductionConfigError('Use start, check or prepare.');
  }
} catch (error) {
  // Only print our own validation errors, never database URLs or credentials.
  console.error('[Production] Launch or release failed. Check the configuration and build logs.');
  if (error instanceof Error && error.name === 'ProductionConfigError') console.error(error.message);
  process.exitCode = 1;
}
