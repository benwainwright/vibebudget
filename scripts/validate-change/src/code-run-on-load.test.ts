import ts from 'typescript';
import { expect, test } from 'vitest';
import { readCodeRunOnLoad } from './code-run-on-load.ts';

const read = (source: string) =>
  readCodeRunOnLoad(
    ts.createSourceFile('file.tsx', source, ts.ScriptTarget.Latest).statements,
    source,
  );

test('finds nothing in a file that only defines functions and types', () => {
  expect(
    read(`
      import { one } from './one.ts';
      export * from './two.ts';
      interface Three { four: string }
      type Five = string;
      function six() { return one; }
      export const seven = () => six(), eight = function () { return 8; };
    `),
  ).toBe('');
});

test('keeps values, and calls made as the file loads, but not what is inside the functions given to them', () => {
  expect(
    read(
      "const LIMIT = 5;\nexport const Card = memo(({ name = 'x' }) => {\n  return name;\n});\nstart();",
    ),
  ).toBe("const LIMIT = 5;\nexport const Card = memo(({ name = 'x' }) =>);\nstart();");
});

test('leaves out what methods do', () => {
  const before = read(
    'class Shop { static size = 1; get name() { return 1; } open() { return 2; } }',
  );
  expect(before).toBe(
    read('class Shop { static size = 1; get name() { return 3; } open() { return 4; } }'),
  );
  expect(before).not.toBe(
    read('class Shop { static size = 2; get name() { return 1; } open() { return 2; } }'),
  );
});

test('keeps a value declared beside a function, and an overload with no body', () => {
  expect(
    read('const one = 1, two = () => 2; let three;\nabstract class A { abstract go(): void }'),
  ).toBe('const one = 1, two = () =>;\nlet three;\nabstract class A { abstract go(): void }');
});

test('keeps an export that gives something another name', () => {
  expect(read("export { one } from './one.ts';\nexport { two as three } from './two.ts';")).toBe(
    "export { two as three } from './two.ts';",
  );
});
