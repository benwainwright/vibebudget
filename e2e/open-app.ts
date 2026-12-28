import type { BrowserContext, Page } from '@playwright/test';
import { forgetSavedPagesOnEachLoad } from './forget-saved-pages.ts';
import { freeLoadedFiles } from './free-loaded-files.ts';
import { startMeasuring } from './measure-coverage.ts';
import { App } from './pages/app.ts';

export async function openApp(context: BrowserContext, shown?: Page): Promise<App> {
  const page = shown ?? (await context.newPage());
  await startMeasuring(page);
  await forgetSavedPagesOnEachLoad(page);
  freeLoadedFiles(page);
  return new App(page);
}
