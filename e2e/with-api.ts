import { test as base } from '@playwright/test';
import { Api } from './support.ts';

export const test = base.extend<{ api: Api }>({
  api: async ({ playwright }, provide) => {
    const api = await Api.fresh(playwright);
    await provide(api);
    await api.dispose();
  },
});
