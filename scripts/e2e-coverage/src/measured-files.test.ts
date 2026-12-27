import { describe, expect, it } from 'vitest';
import { findSourceFile, isMeasured } from './measured-files.ts';

describe('the files that are measured', () => {
  it.each([
    'packages/core/src/money.ts',
    'packages/web/src/pages/DataPage/DataPage.tsx',
    '/home/me/budget/packages/api/src/auth.ts',
  ])('include %s', (file) => {
    expect(isMeasured(file)).toBe(true);
  });

  it.each([
    'packages/web/src/main.tsx',
    'packages/web/src/globals.d.ts',
    'packages/api/src/server.ts',
    'packages/api/src/monzo/mock-bank/create-monzo-mock.ts',
    'packages/web/src/styles/page.css',
    'packages/api/test/auth.test.ts',
  ])('leave out %s', (file) => {
    expect(isMeasured(file)).toBe(false);
  });
});

describe('finding the file behind an address', () => {
  it('finds the web app’s own files', () => {
    expect(findSourceFile('http://localhost:5174/src/cache/cache.ts?t=12')).toBe(
      'packages/web/src/cache/cache.ts',
    );
  });

  it('finds other packages’ files', () => {
    expect(
      findSourceFile('http://localhost:5174/@fs/home/me/budget/packages/core/src/money.ts'),
    ).toBe('packages/core/src/money.ts');
  });

  it.each([
    'http://localhost:5174/@vite/client',
    'http://localhost:5174/node_modules/.vite/deps/react.js',
    'http://localhost:5174/src/main.tsx',
  ])('finds nothing for %s', (url) => {
    expect(findSourceFile(url)).toBeUndefined();
  });
});
