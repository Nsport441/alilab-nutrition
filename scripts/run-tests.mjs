import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const scripts = fileURLToPath(new URL('.', import.meta.url));
// Match the same files on shells that do and do not expand wildcards.
const tests = readdirSync(scripts, { withFileTypes: true })
  .filter(file => file.isFile() && file.name.endsWith('.test.js'))
  .map(file => join(scripts, file.name))
  .sort();

const result = spawnSync(process.execPath, ['--test', ...process.argv.slice(2), ...tests], { stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
