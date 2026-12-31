import { describe, expect, test } from 'bun:test';
import { summariseUnits } from './summarise-units.ts';

const PASSED = { test: 'packages/core/test/dates.test.ts', output: '\n 12 pass\n 0 fail\n' };
const MIXED = {
  test: 'packages/web/test/App.test.tsx',
  output: [
    '(pass) App > opens [2.00ms]',
    '(fail) App > closes [1.25ms]',
    '',
    ' 3 pass',
    ' 1 skip',
    ' 1 fail',
    'Ran 5 tests across 1 file. [2.98s]',
  ].join('\n'),
};

describe('the count of unit tests', () => {
  test('adds up the tests in every file', () => {
    const summary = summariseUnits([PASSED, MIXED], []);
    expect(summary).toContain('## Unit tests\n');
    expect(summary).toContain('| Total | Passed | Failed | Skipped | Files |');
    expect(summary).toContain('| 17 | 15 | 1 | 1 | 2 |');
  });

  test('names the tests that failed', () => {
    const summary = summariseUnits([PASSED, MIXED], []);
    expect(summary).toContain('### Failed\n\n- packages/web/test/App.test.tsx › App > closes\n');
    expect(summariseUnits([PASSED], [])).not.toContain('###');
  });

  test('says when a file stopped before its tests were counted', () => {
    const broken = { test: 'broken.test.ts', output: ' 0 pass\n 1 fail\n 1 error\n' };
    const summary = summariseUnits([broken, { test: 'silent.test.ts', output: '' }], []);
    expect(summary).toContain('### Stopped before finishing\n\n- broken.test.ts\n- silent.test.ts\n');
  });

  test('names the files that no machine ran', () => {
    const summary = summariseUnits([PASSED], ['packages/web/test/App.test.tsx']);
    expect(summary).toContain('### Didn’t run\n\n- packages/web/test/App.test.tsx\n');
  });
});
