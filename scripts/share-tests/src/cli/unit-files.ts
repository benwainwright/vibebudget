import { Glob } from 'bun';
export const tests = ['packages/*/test/**/*.test.{ts,tsx}', 'scripts/*/src/**/*.test.{ts,tsx}']
  .flatMap((pattern) => [...new Glob(pattern).scanSync('.')])
  .toSorted((left, right) => left.localeCompare(right));
export const sources = [...new Glob('{packages,scripts}/*/src/**/*.{ts,tsx}').scanSync('.')].filter(
  (file) => !/(?:\.test\.tsx?$|\/cli\/|\/(?:server|vercel|mock-bank-server)\.ts$|\/main\.tsx$|\.d\.ts$)/.test(file),
);
