import type { BrowserContext } from '@playwright/test';
import { freeLoadedFiles } from './free-loaded-files.ts';
import { startMeasuring } from './measure-coverage.ts';
import { App } from './pages/app.ts';

export async function openApp(context: BrowserContext): Promise<App> {
  const page = await context.newPage();
  await startMeasuring(page);
  freeLoadedFiles(page);
  return new App(page);
}
