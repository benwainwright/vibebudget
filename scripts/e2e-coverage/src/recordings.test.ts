import { existsSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'bun:test';
import { START_RECORDED_API } from './recordings.ts';

describe('recording the end-to-end tests', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each([
    { setting: '1', isMeasuring: true },
    { setting: undefined, isMeasuring: false },
  ])('is on only when asked for: $setting', async ({ setting, isMeasuring }) => {
    vi.stubEnv('E2E_COVERAGE', setting);
    vi.resetModules();
    const { IS_MEASURING } = await import('./recordings.ts');
    expect(IS_MEASURING).toBe(isMeasuring);
  });

  it('starts the API from files that exist', () => {
    const files = START_RECORDED_API.split(' ').filter((part) => part.endsWith('.ts'));
    expect(files).toHaveLength(2);
    expect(files.filter((file) => !existsSync(file))).toEqual([]);
  });
});
