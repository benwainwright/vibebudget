import { existsSync, readFileSync, writeFileSync } from 'node:fs';

export const UNIT_TIMES = 'unit-test-times.json';
export const E2E_TIMES = 'e2e-test-times.json';

export type TestTimes = ReadonlyMap<string, number>;

export const NO_TIMES: TestTimes = new Map();

const isTime = (entry: [string, unknown]): entry is [string, number] => typeof entry[1] === 'number';

export function readTimes(path: string): TestTimes {
  if (!existsSync(path)) {
    return NO_TIMES;
  }
  const saved: unknown = JSON.parse(readFileSync(path, 'utf8'));
  return new Map(Object.entries(saved ?? {}).filter((entry) => isTime(entry)));
}

export function writeTimes(path: string, times: TestTimes) {
  writeFileSync(path, `${JSON.stringify(Object.fromEntries(times), undefined, 2)}\n`);
}
