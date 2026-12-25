import { expect, test } from 'vitest';
import { readModule } from './read-module.ts';

const read = (source: string) => readModule('file.ts', source);

test.each([
  ["import { one, two as renamed } from './a.ts';", ['one', 'two']],
  ["import { one, type Two } from './a.ts';", ['one']],
  ["import everything from './a.ts';", 'all'],
  ["import * as everything from './a.ts';", 'all'],
  ["import './a.ts';", 'all'],
  ["const load = () => import('./a.ts');", 'all'],
])('reads what %s uses', (source, names) => {
  expect(read(source).imports).toEqual([{ specifier: './a.ts', names }]);
});

test.each(["import type { One } from './a.ts';", "import { type One } from './a.ts';", 'export const one = 1;'])(
  'finds nothing used when running %s',
  (source) => {
    expect(read(source).imports).toEqual([]);
  },
);

test('reads what is passed on from other files', () => {
  const { reExports, hasOwnCode } = read(
    "export * from './a.ts';\nexport { one as first } from './b.ts';\nexport type { Two } from './c.ts';",
  );
  expect(reExports).toEqual([
    { specifier: './a.ts', names: 'all', isStar: true },
    { specifier: './b.ts', names: ['first'], isStar: false },
  ]);
  expect(hasOwnCode).toBe(false);
});

test('reads every way of exporting something', () => {
  const { ownExports, hasOwnCode } = read(`
    export const one = 1, { two, nested: [three, , four] } = values;
    export function five() {}
    export class Six {}
    export enum Seven {}
    export default function () {}
    export interface Eight {}
    const nine = 9;
    const hidden = 0;
    export { nine as renamed };
    export default hidden;
  `);
  expect([...ownExports]).toEqual(['one', 'two', 'three', 'four', 'five', 'Six', 'Seven', 'renamed']);
  expect(hasOwnCode).toBe(true);
});
