import { existsSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { FEATURE_AREAS, WHOLE_APP_SPECS } from './feature-areas.ts';
import { REPOSITORY_ENTRY } from './file-kinds.ts';

const ROOT = new URL('../../../', import.meta.url);

test('every end-to-end test file belongs to a feature, and every one listed exists', () => {
  const listed = new Set([...WHOLE_APP_SPECS, ...FEATURE_AREAS.flatMap(({ specs }) => specs)]);
  const existing = readdirSync(new URL('e2e', ROOT))
    .filter((name) => name.endsWith('.spec.ts'))
    .map((name) => `e2e/${name}`);
  expect(listed).toEqual(new Set(existing));
});

test('the repository entry is where it’s looked for', () => {
  expect(existsSync(new URL(REPOSITORY_ENTRY, ROOT))).toBe(true);
});
