import { describe, expect, it } from 'vitest';
import { countFunctions } from './count-functions.ts';

const countIn = (source: string, recorded: Record<string, number>) => {
  const functions = Object.entries(recorded).map(([text, count]) => ({
    start: source.indexOf(text),
    end: source.indexOf(text) + text.length,
    count,
  }));
  const found = countFunctions({ sourcePath: 'core/one.ts', source, data: { functions } });
  return found.map(({ start, end, count }) => ({ code: source.slice(start, end), count }));
};

describe('counting how often each function ran', () => {
  it('counts a function once, however the API and the browser each recorded where it is', () => {
    const source = 'const name = (field) => `a date for ${field}`;';
    expect(countIn(source, { '(field) => `a date for ${field}`': 8, 'field) =>': 0 })).toEqual([
      { code: '(field) => `a date for ${field}`', count: 8 },
    ]);
  });

  it('keeps a function given to another as a default apart from it', () => {
    const source = 'function outer(inner = () => 1) { return inner(); }';
    expect(countIn(source, { [source]: 2, '() => 1': 0 })).toEqual([
      { code: source, count: 2 },
      { code: '() => 1', count: 0 },
    ]);
  });

  it('recognises a function recorded from its body, or from the bracket before it', () => {
    const source = 'show((id) => (\n  draw(id)\n)); list.map(\n  (part) => part.name,\n);';
    expect(countIn(source, { '(\n  draw(id)\n)': 3, '(\n  (part) => part.name,\n': 4 })).toEqual([
      { code: '(id) => (\n  draw(id)\n)', count: 3 },
      { code: '(part) => part.name', count: 4 },
    ]);
  });

  it('recognises a function recorded from the text before it', () => {
    const source =
      "const keys = new Map([['Down', () => step(1)]]); const names = group(all, ([, named]) => named,\n);";
    expect(countIn(source, { "'Down', () => step(1)": 3, ', ([, named]) => named,\n': 4 })).toEqual(
      [
        { code: '() => step(1)', count: 3 },
        { code: '([, named]) => named', count: 4 },
      ],
    );
  });

  it('says a function nothing recorded never ran, and ignores what isn’t a function', () => {
    const source = 'type Run = () => void; class Shop { public open() { return true; } }';
    expect(countIn(source, { 'class Shop': 1 })).toEqual([
      { code: 'public open() { return true; }', count: 0 },
    ]);
  });

  it('finds nothing in a file with no code', () => {
    expect(countFunctions({ sourcePath: 'core/types.ts' })).toEqual([]);
  });
});
