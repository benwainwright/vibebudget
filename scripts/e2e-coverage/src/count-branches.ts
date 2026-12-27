import type { BranchRange, MeasuredFile } from './measured-file.ts';

const PUNCTUATION = new Set([' ', '\n', ';', ')', ',']);

function withoutPunctuationAfter(code: string): string {
  const characters = code.split('');
  return code.slice(0, characters.findLastIndex((character) => !PUNCTUATION.has(character)) + 1);
}

export function countBranches({ source = '', data }: MeasuredFile): BranchRange[] {
  const branches = new Map<string, BranchRange>();
  const recorded = data?.branches ?? [];
  for (const { start, end, count, none = false } of recorded) {
    const code = withoutPunctuationAfter(source.slice(start, end));
    const key = `${String(start)} ${code} ${String(none)}`;
    branches.set(key, {
      start,
      end: start + code.length,
      count: count + (branches.get(key)?.count ?? 0),
      none,
    });
  }
  return Array.from(branches, ([, branch]) => branch);
}
