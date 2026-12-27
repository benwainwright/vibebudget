import { isListOf, isRecord, isText, isTextList } from './shapes.ts';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Pass, PassStore } from './passed-tests.ts';
import type { TestRun } from './run-collector.ts';
import { RUNS_FILE } from './unit-tests.ts';

const readJson = (file: string): unknown => {
  try {
    const read: unknown = JSON.parse(readFileSync(file, 'utf8'));
    return read;
  } catch {
    return undefined;
  }
};

const isPass = (value: unknown): value is Pass =>
  isRecord(value) &&
  isText(value['test']) &&
  isTextList(value['filesRun']) &&
  isText(value['fingerprint']);

const isTestRun = (value: unknown): value is TestRun =>
  isRecord(value) &&
  isText(value['test']) &&
  [value['filesRun'], value['filesLoaded'], value['setupFiles']].every((files) =>
    isTextList(files),
  );

export const openPassStore = (folder: string): PassStore => {
  const findFile = (test: string) => path.join(folder, `${encodeURIComponent(test)}.json`);
  return {
    read: (test) => {
      const pass = readJson(findFile(test));
      return isPass(pass) ? pass : undefined;
    },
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
  const runs = readJson(path.join(folder, RUNS_FILE));
  rmSync(folder, { recursive: true, force: true });
  return isListOf(runs, isTestRun) ? runs : [];
};
