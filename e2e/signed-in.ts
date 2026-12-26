import type { Browser, BrowserContextOptions } from '@playwright/test';
import { openApp } from './open-app.ts';
import type { App } from './pages/app.ts';
import type { Api } from './support.ts';

interface SignedInOptions {
  browser: Browser;
  api: Api;
  options?: BrowserContextOptions;
}

export async function signedIn({ browser, api, options = {} }: SignedInOptions): Promise<App> {
  const context = await browser.newContext(options);
  await context.addInitScript((token) => {
    if (sessionStorage.getItem('e2e.started') !== null) {
      return;
    }
    sessionStorage.setItem('e2e.started', '1');
    localStorage.setItem('budget.token', token);
  }, api.token);
  return openApp(context);
}
