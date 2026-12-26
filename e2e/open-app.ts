import type { BrowserContext } from '@playwright/test';
import { startMeasuring } from './measure-coverage.ts';
import { App } from './pages/app.ts';

export async function openApp(context: BrowserContext): Promise<App> {
  const page = await context.newPage();
  await startMeasuring(page);
  return new App(page);
}
