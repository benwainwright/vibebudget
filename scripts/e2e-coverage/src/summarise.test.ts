import { describe, expect, it } from 'vitest';
import { countFile, summarise } from './summarise.ts';

const file = (sourcePath: string, [covered, total]: [number, number]) => ({
  sourcePath,
  summary: {
    functions: { covered, total },
    branches: { covered: 1, total: 4 },
    lines: { covered: 2, total: 3 },
  },
});

const NO_ROUTES = { byBrowser: [], byOthers: [], never: [] };

describe('the summary of what the end-to-end tests ran', () => {
  it('adds up each package and the whole app, rounding down', () => {
    const summary = summarise(
      [file('packages/api/src/auth.ts', [2, 3]), file('packages/core/src/money.ts', [1, 1])],
      NO_ROUTES,
    );
    expect(summary).toContain(
      '| api | 66% | 25% | 66% |\n| core | 100% | 25% | 66% |\n| All | 75% | 25% | 66% |',
    );
  });

  it('lists pages from the least covered, each settings page on its own', () => {
    const summary = summarise(
      [
        file('packages/web/src/pages/DataPage/DataPage.tsx', [3, 3]),
        file('packages/web/src/pages/DataPage/useDataPage.ts', [0, 1]),
        file('packages/web/src/pages/settings/UsersPage/UsersPage.tsx', [1, 4]),
        file('packages/web/src/pages/HomePage/types.ts', [0, 0]),
      ],
      NO_ROUTES,
    );
    expect(summary).toContain(
      '| --- | --- | --- |\n| settings/UsersPage | 25% | 3 |\n| DataPage | 75% | 1 |\n\n',
    );
    expect(summary).not.toContain('HomePage');
  });

  it('names the routes nothing called, and those the web app didn’t', () => {
    const summary = summarise([], {
      byBrowser: ['GET /api/a', 'GET /api/b'],
      byOthers: ['ALL /api/mcp'],
      never: ['GET /api/c'],
    });
    expect(summary).toContain('The web app called 2 of 4 routes.');
    expect(summary).toContain('### Never called (1)\n\n- `GET /api/c`\n');
    expect(summary).toContain(
      '<summary>Called, but not by the web app (1)</summary>\n\n- `ALL /api/mcp`\n',
    );
  });

  it('names the files where no function ran, leaving out those without any', () => {
    const summary = summarise(
      [
        file('packages/core/src/two.ts', [0, 1]),
        file('packages/core/src/one.ts', [0, 2]),
        file('packages/core/src/types.ts', [0, 0]),
        file('packages/core/src/used.ts', [1, 2]),
      ],
      NO_ROUTES,
    );
    expect(
      summary.endsWith(
        '## Files where no function ran\n\n- `packages/core/src/one.ts`\n- `packages/core/src/two.ts`\n',
      ),
    ).toBe(true);
  });

  it('counts nothing as fully covered and says when a list is empty', () => {
    const summary = summarise([], NO_ROUTES);
    expect(summary).toContain('| All | 100% | 100% | 100% |');
    expect(summary).toContain('## Files where no function ran\n\nNone.\n');
  });
});

describe('counting one file', () => {
  it('counts functions and branches from its source, and keeps its lines', () => {
    const source = 'const one = (a) => (a ? b : c); const two = () => 1;';
    const functions = [{ start: source.indexOf('(a)'), end: source.indexOf(';'), count: 2 }];
    const branches = [
      { start: source.indexOf('b :'), end: source.indexOf('b :') + 1, count: 2 },
      { start: source.indexOf('c);'), end: source.indexOf('c);') + 1, count: 0 },
    ];
    const lines = { covered: 1, total: 1 };
    expect(
      countFile({
        sourcePath: 'core/one.ts',
        source,
        data: { functions, branches },
        summary: { lines },
      }),
    ).toEqual({
      sourcePath: 'core/one.ts',
      summary: { functions: { covered: 1, total: 2 }, branches: { covered: 1, total: 2 }, lines },
    });
  });
});
