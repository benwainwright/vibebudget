import path from 'node:path';
import type { Command } from './run-command.ts';

export const RUNS_FILE = 'runs.json';

const RECORDER = path.join(import.meta.dirname, 'cli/test-recorder.ts');

interface UnitTests {
  tests: string[];
  limits?: string[] | undefined;
  folderForRuns: string;
}

export const planUnitTests = ({ tests, limits = [], folderForRuns }: UnitTests): Command => ({
  name: 'Unit tests',
  command: 'vitest',
  options: [
    'run',
    ...tests,
    ...limits,
    '--coverage.enabled=true',
    '--coverage.provider=custom',
    `--coverage.customProviderModule=${RECORDER}`,
    `--coverage.reportsDirectory=${folderForRuns}`,
  ],
});
