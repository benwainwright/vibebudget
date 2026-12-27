import type { Codebase } from './codebase.ts';
import { follow } from './follow.ts';
import type { TakeFingerprint, TestedCode } from './fingerprint.ts';
import type { TestRun } from './run-collector.ts';
import { sortUnique } from './sort-unique.ts';

export interface Pass extends TestedCode {
  fingerprint: string;
}

export interface PassStore {
  read: (test: string) => Pass | undefined;
  save: (pass: Pass) => void;
}

export interface PassMemory {
  readPass: PassStore['read'];
  takeFingerprint: TakeFingerprint;
}

export interface FingerprintedCode {
  codebase: Codebase;
  takeFingerprint: TakeFingerprint;
}

export interface SplitTests {
  toRun: string[];
  alreadyPassed: string[];
}

const READS_THE_REPOSITORY = /^scripts\//;

const hasPassedAsItIs = (pass: Pass | undefined, takeFingerprint: TakeFingerprint) =>
  pass !== undefined && takeFingerprint(pass) === pass.fingerprint;

export const splitTests = (
  tests: string[],
  { readPass, takeFingerprint }: PassMemory,
): SplitTests => {
  const alreadyPassed = tests.filter((test) => hasPassedAsItIs(readPass(test), takeFingerprint));
  return { alreadyPassed, toRun: tests.filter((test) => !alreadyPassed.includes(test)) };
};

const findFilesRun = (
  { test, filesRun, filesLoaded, setupFiles }: TestRun,
  { dependencies }: Codebase,
) => {
  const findNext = (file: string) => dependencies.get(file) ?? [];
  const expected = new Set(follow([test], findNext));
  const loadedUnexpectedly = filesLoaded.filter((file) => !expected.has(file));
  return sortUnique([...filesRun, ...loadedUnexpectedly, ...follow(setupFiles, findNext)]);
};

export const describePasses = (
  runs: TestRun[],
  { codebase, takeFingerprint }: FingerprintedCode,
): Pass[] =>
  runs
    .filter(({ test }) => !READS_THE_REPOSITORY.test(test))
    .map((run) => ({ test: run.test, filesRun: findFilesRun(run, codebase) }))
    .filter(({ filesRun }) => filesRun.every((file) => codebase.paths.includes(file)))
    .map((tested) => ({ ...tested, fingerprint: takeFingerprint(tested) }));
