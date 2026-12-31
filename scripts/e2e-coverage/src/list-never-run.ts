import { countBranches } from './count-branches.ts';
import { countFunctions } from './count-functions.ts';
import type { MeasuredFile, Range } from './measured-file.ts';

const LONGEST_EXCERPT = 80;

const findLine = (source: string, position: number): number => source.slice(0, position).split('\n').length;

const takeExcerpt = (source: string, { start, end }: Range): string =>
  source.slice(start, end).replaceAll(/\s+/g, ' ').trim().slice(0, LONGEST_EXCERPT);

const isWithin = (inner: Range, outer: Range): boolean => inner.start >= outer.start && inner.end <= outer.end;

function listInFile(file: MeasuredFile): string[] {
  const { sourcePath, source = '' } = file;
  const describe = (kind: string, range: Range) =>
    `${sourcePath}:${String(findLine(source, range.start))} ${kind} ${takeExcerpt(source, range)}`;
  const functions = countFunctions(file).filter(({ count }) => count === 0);
  const branches = countBranches(file).filter(({ count }) => count === 0);
  return [
    ...functions.map((range) => describe('function', range)),
    ...branches
      .filter((branch) => functions.every((whole) => !isWithin(branch, whole)))
      .map((range) => describe(range.none === true ? 'always' : 'branch', range)),
  ];
}

export const listNeverRun = (files: MeasuredFile[]): string => `${files.flatMap((file) => listInFile(file)).join('\n')}\n`;
