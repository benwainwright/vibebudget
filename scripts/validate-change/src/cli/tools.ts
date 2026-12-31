import { existsSync, readFileSync } from 'node:fs';
import { openPassStore, takeRuns } from '#scripts/validate-change/src/pass-store.ts';
import { readOutput, runQuietly } from '#scripts/validate-change/src/run-command.ts';
import { describeSurroundings } from '#scripts/validate-change/src/surroundings.ts';
import type { HookTools } from '#scripts/validate-change/src/validate-change.ts';

const INSTALLED_PACKAGES = 'node_modules/.package-lock.json';
export const PASSED_TESTS = 'node_modules/.cache/passed-tests';

export const tools: HookTools = {
  approvedConfig: process.env['APPROVED_CONFIG'] ?? '',
  readGit: async (options) => readOutput({ name: `git ${options.join(' ')}`, command: 'git', options }),
  readSource: (path) => readFileSync(path, 'utf8'),
  isThere: existsSync,
  runQuietly,
  print: (line) => {
    process.stdout.write(`${line}\n`);
  },
  describeSurroundings: () => describeSurroundings(new Date(), readFileSync(INSTALLED_PACKAGES, 'utf8')),
  passes: openPassStore(PASSED_TESTS),
  folderForRuns: `${PASSED_TESTS}-${String(process.pid)}`,
  takeRuns,
  readClock: () => Date.now(),
};
