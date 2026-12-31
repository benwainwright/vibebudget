import type { Command } from './run-command.ts';

export const RUNS_FILE = 'runs.json';

interface UnitTests {
  tests: string[];
  limits?: string[] | undefined;
  folderForRuns: string;
}

export const planUnitTests = ({ tests, limits = [], folderForRuns }: UnitTests): Command => ({
  name: 'Unit tests',
  command: 'bun',
  options: ['scripts/share-tests/src/cli/unit-runner.ts', `--record=${folderForRuns}`, ...tests, ...limits],
});
