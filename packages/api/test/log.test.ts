import { beforeEach, expect, it, vi } from 'bun:test';

beforeEach(() => {
  vi.resetModules();
});

it('logs from info up unless told otherwise', async () => {
  vi.stubEnv('LOG_LEVEL', undefined);
  const { log } = await import('#src/log.ts');
  expect(log.level).toBe('info');
});

it('logs at the level it’s given', async () => {
  vi.stubEnv('LOG_LEVEL', 'warn');
  const { log } = await import('#src/log.ts');
  expect(log.level).toBe('warn');
});
