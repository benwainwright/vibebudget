import { existsSync, readFileSync } from 'node:fs';
import { readOutput, runLive, runQuietly } from './run-command.ts';
import { isStagedChangeValid } from './validate-change.ts';

const hasPassed = await isStagedChangeValid({
  readGit: async (options) => readOutput({ name: `git ${options.join(' ')}`, command: 'git', options }),
  readSource: (path) => readFileSync(path, 'utf8'),
  isThere: existsSync,
  runQuietly,
  runLive,
  print: (line) => {
    process.stdout.write(`${line}\n`);
  },
});

process.exitCode = hasPassed ? 0 : 1;
