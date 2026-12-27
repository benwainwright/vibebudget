import { describe, expect, it } from 'vitest';
import { listNeverRun } from './list-never-run.ts';

const source = [
  'const one = () => {',
  '  if (a) {',
  '    b();',
  '  }',
  '};',
  'const two = () => (c ? d : e);',
].join('\n');
const rangeOf = (text: string, count: number) => ({
  start: source.indexOf(text),
  end: source.indexOf(text) + text.length,
  count,
});

describe('listing what never ran', () => {
  it('gives the place and code of each function', () => {
    const functions = [rangeOf('() => {', 3), rangeOf('() => (c ? d : e)', 0)];
    expect(listNeverRun([{ sourcePath: 'core/one.ts', source, data: { functions } }])).toBe(
      'core/one.ts:6 function () => (c ? d : e)\n',
    );
  });

  it('gives the code of each branch, and says which conditions were always true', () => {
    const functions = [rangeOf('() => {', 3), rangeOf('() => (c', 4)];
    const branches = [
      rangeOf('b();\n  }', 0),
      { ...rangeOf('if (a) {', 0), none: true },
      rangeOf('d', 4),
    ];
    expect(
      listNeverRun([{ sourcePath: 'core/one.ts', source, data: { functions, branches } }]),
    ).toBe('core/one.ts:3 branch b(); }\ncore/one.ts:2 always if (a) {\n');
  });

  it('leaves out branches in a function that never ran', () => {
    const functions = [rangeOf('() => {', 1)];
    const branches = [rangeOf('d : e', 0), { ...rangeOf('c ? d', 0), none: true }];
    expect(
      listNeverRun([{ sourcePath: 'core/one.ts', source, data: { functions, branches } }]),
    ).toBe('core/one.ts:6 function () => (c ? d : e)\n');
  });

  it('has nothing to say about a file with no code', () => {
    expect(listNeverRun([{ sourcePath: 'core/types.ts' }])).toBe('\n');
  });
});
