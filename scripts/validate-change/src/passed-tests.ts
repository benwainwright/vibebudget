import type { Codebase } from './codebase.ts';
import { follow } from './follow.ts';
import type { TakeFingerprint, TestedCode } from './fingerprint.ts';
import type { TestRun } from './run-collector.ts';
import { sortUnique } from './sort-unique.ts';

export interface Failure {
  output: string;
  savedAt: number;
}

export interface Pass extends TestedCode {
  fingerprint: string;
  failure?: Failure;
}

export interface FailedTest extends Failure {
  test: string;
}

export interface PassStore {
  read: (test: string) => Pass | undefined;
  save: (pass: Pass) => void;
}

export interface PassMemory {
  readPass: PassStore['read'];
  takeFingerprint: TakeFingerprint;
  now: number;
}

export interface FingerprintedCode {
  codebase: Codebase;
  takeFingerprint: TakeFingerprint;
}

export interface RunsToRemember extends FingerprintedCode {
  runs: TestRun[];
  savedAt: number;
}

export interface SplitTests {
  toRun: string[];
  alreadyPassed: string[];
  alreadyFailed: FailedTest[];
}

const READS_THE_REPOSITORY = /^scripts\//;
const LONGEST_FAILURE_REUSE = 900_000;
const NEVER_RUN: Failure = { output: '', savedAt: -Infinity };

const readUnchanged = (test: string, { readPass, takeFingerprint }: PassMemory) => {
  const pass = readPass(test);
  return pass !== undefined && takeFingerprint(pass) === pass.fingerprint ? pass : undefined;
};

const isRecent = ({ savedAt }: Failure, now: number) => now - savedAt < LONGEST_FAILURE_REUSE;

export const splitTests = (tests: string[], memory: PassMemory): SplitTests => {
  const split: SplitTests = { toRun: [], alreadyPassed: [], alreadyFailed: [] };
  for (const test of tests) {
    const { failure } = readUnchanged(test, memory) ?? { failure: NEVER_RUN };
    if (failure === undefined) {
      split.alreadyPassed.push(test);
    } else if (isRecent(failure, memory.now)) {
      split.alreadyFailed.push({ test, ...failure });
    } else {
      split.toRun.push(test);
    }
  }
  return split;
};

const findFilesRun = ({ test, filesRun, filesLoaded, setupFiles, failure }: TestRun, { dependencies }: Codebase) => {
  const findNext = (file: string) => dependencies.get(file) ?? [];
  const expected = new Set(follow([test], findNext));
  const loadedUnexpectedly = filesLoaded.filter((file) => !expected.has(file));
  const reachable = failure === undefined ? [] : [...expected];
  return sortUnique([...filesRun, ...loadedUnexpectedly, ...reachable, ...follow(setupFiles, findNext)]);
};

const describeFailure = ({ failure }: TestRun, savedAt: number) => (failure === undefined ? {} : { failure: { output: failure, savedAt } });

export const describePasses = ({ runs, codebase, takeFingerprint, savedAt }: RunsToRemember): Pass[] =>
  runs
    .filter(({ test }) => !READS_THE_REPOSITORY.test(test))
    .map((run) => ({
      test: run.test,
      filesRun: findFilesRun(run, codebase),
      ...describeFailure(run, savedAt),
    }))
    .filter(({ filesRun }) => filesRun.every((file) => codebase.paths.includes(file)))
    .map((tested) => ({ ...tested, fingerprint: takeFingerprint(tested) }));
