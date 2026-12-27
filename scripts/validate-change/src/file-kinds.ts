const APP_WIDE_SETTINGS = new Set(['package.json', 'package-lock.json', 'vitest.config.ts']);
const PACKAGE_WIDE_SETTING =
  /^packages\/[^/]+\/(?:[^/]+\.html|vite\.config\.ts|vitest\.config\.ts|package\.json)$/;
const APP_ENTRY = /\/(?:app|main|server|vercel|mock-bank-server)\.tsx?$/i;

export const REPOSITORY_ENTRY = 'packages/api/src/repository/repository.ts';

export const isUnitTest = (file: string): boolean => /\.test\.tsx?$/.test(file);

export const isTestHelper = (file: string): boolean =>
  /\/(?:test|testing)\//.test(file) && !isUnitTest(file);

export const isWholeAppTest = (file: string): boolean => /\/app\.test\.tsx?$/i.test(file);

export const isAppEntry = (file: string): boolean =>
  APP_ENTRY.test(file) || file === REPOSITORY_ENTRY;

export const isAppWideSetting = (file: string): boolean =>
  APP_WIDE_SETTINGS.has(file) || PACKAGE_WIDE_SETTING.test(file);

export const isAppCode = (file: string): boolean =>
  /^(?:packages|scripts)\//.test(file) && !isAppWideSetting(file);

export const isLintable = (file: string): boolean => /\.(?:[cm]?js|tsx?)$/.test(file);

export const findPackage = (file: string): string =>
  /^packages\/[^/]+|^[^/]+/.exec(file)?.[0] ?? file;

export const isUnitTestBeside = (file: string, test: string): boolean => {
  const pathWithoutExtension = file.replace(/\.[^./]+$/, '');
  const mirroredPath = pathWithoutExtension.replace('/src/', '/test/');
  return (
    isUnitTest(test) &&
    [pathWithoutExtension, mirroredPath].some((place) => test.startsWith(`${place}.`))
  );
};
