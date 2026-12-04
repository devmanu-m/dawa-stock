import { config, parse } from 'dotenv';
import { existsSync, readFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const currentFile = fileURLToPath(import.meta.url);
const root = resolve(dirname(currentFile), '..');
const testPath = resolve(root, '.env.test');

if (!existsSync(testPath)) {
  throw new Error('api/.env.test is missing. Create it with the TEST database URL.');
}

const testEnv = parse(readFileSync(testPath));
const mainPath = resolve(root, '.env');

if (existsSync(mainPath)) {
  const mainEnv = parse(readFileSync(mainPath));

  if (!testEnv.DATABASE_URL || mainEnv.DATABASE_URL === testEnv.DATABASE_URL) {
    throw new Error(
      '.env.test must point at a different database from .env. Refusing to run, because the tests delete data.',
    );
  }
}

// override: true makes sure the test values win over anything already set
config({ path: testPath, override: true });
