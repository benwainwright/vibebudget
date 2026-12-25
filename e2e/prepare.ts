import { required } from '../packages/core/src/index.ts';
import { test, type PlaywrightWorkerArgs } from '@playwright/test';
import type { App } from './pages/app.ts';
import type { Api } from './support.ts';

type Fixtures = Pick<PlaywrightWorkerArgs, 'browser' | 'playwright'>;

export function prepare<Prepared extends { api: Api; app: App }>(start: (fixtures: Fixtures) => Promise<Prepared>): () => Prepared {
  const started: Prepared[] = [];

  test.beforeAll(async ({ browser, playwright }) => {
    started.push(await start({ browser, playwright }));
  });

  test.afterAll(async () => {
    for (const { api, app } of started) {
      await app.close();
      await api.dispose();
    }
  });

  return () => required(started.at(-1));
}
