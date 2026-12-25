import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Pass, PassStore } from './passed-tests.ts';
import type { TestRun } from './run-collector.ts';
import { RUNS_FILE } from './unit-tests.ts';

const readJson = (file: string): unknown => {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as unknown;
  } catch {
    return undefined;
  }
};

export const openPassStore = (folder: string): PassStore => {
  const findFile = (test: string) => path.join(folder, `${encodeURIComponent(test)}.json`);
  return {
    read: (test) => readJson(findFile(test)) as Pass | undefined,
    save: (pass) => {
      const file = findFile(pass.test);
      const draft = `${file}.${String(process.pid)}`;
      mkdirSync(folder, { recursive: true });
      writeFileSync(draft, JSON.stringify(pass));
      renameSync(draft, file);
    },
  };
};

export const takeRuns = (folder: string): TestRun[] => {
  const runs = readJson(path.join(folder, RUNS_FILE)) as TestRun[] | undefined;
  rmSync(folder, { recursive: true, force: true });
  return runs ?? [];
};
