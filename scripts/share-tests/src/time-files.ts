import type { TestTimes } from './test-times.ts';

export interface TestRun {
  readonly file: string;
  readonly startedAt: number;
  readonly duration: number;
}

function timeFile(runs: readonly TestRun[]): number {
  const start = Math.min(...runs.map(({ startedAt }) => startedAt));
  const end = Math.max(...runs.map(({ startedAt, duration }) => startedAt + duration));
  return end - start;
}

export function timeFiles(runs: readonly TestRun[]): TestTimes {
  const files = new Set(runs.map(({ file }) => file));
  return new Map([...files].map((file) => [file, timeFile(runs.filter((run) => run.file === file))]));
}
