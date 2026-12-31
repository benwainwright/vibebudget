import type { TestTimes } from './test-times.ts';

interface Work {
  readonly files: readonly string[];
  readonly times: TestTimes;
  readonly machines: number;
}

interface TimedFile {
  readonly file: string;
  readonly time: number;
}

interface Share {
  readonly files: readonly string[];
  readonly total: number;
}

const NOTHING: Share = { files: [], total: 0 };

const resolveTie = (left: string, right: string) => (left < right ? -1 : 1);

function findAverage(times: TestTimes): number {
  let total = 0;
  for (const time of times.values()) {
    total += time;
  }
  return times.size === 0 ? 1 : total / times.size;
}

function giveToLightest(shares: readonly Share[], { file, time }: TimedFile): Share[] {
  const least = Math.min(...shares.map(({ total }) => total));
  const lightest = shares.findIndex(({ total }) => total === least);
  return shares.map((share, index) => (index === lightest ? { files: [...share.files, file], total: share.total + time } : share));
}

export function shareOut({ files, times, machines }: Work): (readonly string[])[] {
  const average = findAverage(times);
  const slowestFirst = files
    .map((file) => ({ file, time: times.get(file) ?? average }))
    .toSorted((left, right) => (left.time === right.time ? resolveTie(left.file, right.file) : right.time - left.time));
  let shares = Array.from({ length: machines }, () => NOTHING);
  for (const timed of slowestFirst) {
    shares = giveToLightest(shares, timed);
  }
  return shares.map((share) => share.files);
}
