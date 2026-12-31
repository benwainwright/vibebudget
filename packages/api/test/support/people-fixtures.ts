import { expect } from 'bun:test';
import { perTest } from './per-test.ts';
import { createTestApp, type TestApp } from './test-app.ts';

export type Call = Awaited<ReturnType<TestApp['signIn']>>;

export const PASSWORD = 'correct horse';

export const testApp = perTest(() => createTestApp({ cronSecret: 'cron', buildId: 'build' }));

export async function add(name: string): Promise<{ id: string; call: Call }> {
  const { status, body } = await testApp.call('POST', '/users', { name, password: PASSWORD });
  expect(status).toBe(201);
  return { id: body.id, call: await testApp.signIn(PASSWORD, name) };
}
