import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = fileURLToPath(new URL('../.env', import.meta.url));
const hex = () => randomBytes(32).toString('hex');
const lines = [
  '# EnvVault V3. Keep this file private; back up the master key separately.',
  `POSTGRES_PASSWORD=${hex()}`,
  `ENVVAULT_MASTER_KEY=${hex()}`,
  `ENVVAULT_SETUP_TOKEN=${hex()}`,
  'APP_ORIGIN=http://localhost:3000',
  'WEB_PORT=3000',
  'BIND_ADDRESS=127.0.0.1',
  'ENVVAULT_ACTIVE_KEY_VERSION=1',
  "ENVVAULT_EXTRA_KEYS='{}'",
  '',
];
try {
  writeFileSync(file, lines.join('\n'), { flag: 'wx', mode: 0o600 });
  console.log('Created .env with independent random keys. Open the file privately to obtain the setup token.');
} catch (error) {
  if (error?.code === 'EEXIST') console.error('.env already exists. Refusing to replace a possible encryption key.');
  else console.error('Could not create .env. Check directory permissions.');
  process.exitCode = 1;
}
