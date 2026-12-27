import { expect, test } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api } from './support.ts';

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const app = await signedIn({ browser, api });
  return { app, api };
});

test('opens the getting started guide from Settings, and goes from it to a page it talks about', async () => {
  const { page, shell } = prepared().app;
  await page.goto('/settings');
  await page.getByRole('link', { name: /^Getting started guide/ }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Getting started with Budget' }),
  ).toBeVisible();
  const pictures = await page.getByRole('img').all();
  for (const picture of pictures) {
    await picture.scrollIntoViewIfNeeded();
    await expect
      .poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBeGreaterThan(0);
  }
  await page.getByRole('link', { name: 'Settings, Scheduled' }).click();
  await expect(page).toHaveURL('/settings/scheduled');
  await expect(shell.heading('Scheduled')).toBeVisible();
});
