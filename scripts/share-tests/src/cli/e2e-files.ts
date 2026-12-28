import { readdirSync } from 'node:fs';
import { shareOut } from '#scripts/share-tests/src/share-out.ts';
import { E2E_TIMES, readTimes } from '#scripts/share-tests/src/test-times.ts';

const FOLDER = 'e2e';
const ARGUMENTS_BEFORE = 2;

const [machine = 1, machines = 1] = process.argv.slice(ARGUMENTS_BEFORE).map(Number);
const files = readdirSync(FOLDER)
  .filter((file) => file.endsWith('.spec.ts'))
  .map((file) => `${FOLDER}/${file}`);
const own = shareOut({ files, times: readTimes(E2E_TIMES), machines })[machine - 1] ?? [];
process.stdout.write(`${own.join('\n')}\n`);
