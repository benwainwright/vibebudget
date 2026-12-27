import { describe, expect, it } from 'vitest';
import { countBranches } from './count-branches.ts';

const source = 'if (a) { b(); }\nreturn a ? text : null;\n';
const rangeOf = (text: string, count: number) => ({
  start: source.indexOf(text),
  end: source.indexOf(text) + text.length,
  count,
});

describe('counting how often each branch ran', () => {
  it('counts a branch once, though the API and the browser recorded different ends', () => {
    const branches = [
      rangeOf('text ', 3),
      rangeOf('text', 2),
      rangeOf('null;\n', 0),
      rangeOf('null', 0),
    ];
    expect(countBranches({ sourcePath: 'core/one.ts', source, data: { branches } })).toEqual([
      { ...rangeOf('text', 5), none: false },
      { ...rangeOf('null', 0), none: false },
    ]);
  });

  it('keeps a condition’s missing else apart from its body', () => {
    const branches = [
      { ...rangeOf('if (a) { b(); }', 0), none: true },
      rangeOf('if (a) { b(); }', 4),
    ];
    expect(countBranches({ sourcePath: 'core/one.ts', source, data: { branches } })).toHaveLength(
      2,
    );
  });

  it('finds nothing in a file with no code', () => {
    expect(countBranches({ sourcePath: 'core/types.ts' })).toEqual([]);
  });
});
