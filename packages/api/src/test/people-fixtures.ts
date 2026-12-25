import { type TestApp, createTestApp } from './test-app.ts';
import { perTest } from './per-test.ts';
import { expect } from 'vitest';

export type Call = Awaited<ReturnType<TestApp['signIn']>>;

export const PASSWORD = 'correct horse';

export const testApp = perTest(() => createTestApp({ cronSecret: 'cron', buildId: 'build' }));

export async function add(name: string): Promise<{ id: string; call: Call }> {
  const { status, body } = await testApp.call('POST', '/users', { name, password: PASSWORD });
  expect(status).toBe(201);
  return { id: body.id, call: await testApp.signIn(PASSWORD, name) };
}
