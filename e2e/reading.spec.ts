import { expect, test } from '@playwright/test';
import { budgetOn } from './accessibility.ts';
import { prepare } from './prepare.ts';

test.describe.configure({ mode: 'serial' });

const prepared = prepare(({ browser, playwright }) =>
  budgetOn({ options: {}, browser, playwright }),
);

test('makes everything bigger for someone who reads bigger text', async () => {
  const { shell, page } = prepared().app;
  const sizeOf = async () =>
    shell.mainMenu
      .getByRole('link', { name: 'Budget' })
      .evaluate((link) => getComputedStyle(link).fontSize);
  await expect.poll(sizeOf).toBe('14px');
  const browser = await page.context().newCDPSession(page);
  await browser.send('Page.setFontSizes', { fontSizes: { standard: 24 } });
  await page.reload();
  await expect.poll(sizeOf).toBe('21px');
  await browser.send('Page.setFontSizes', { fontSizes: { standard: 16 } });
});

test('leaves only the column names in place on a screen zoomed right in', async () => {
  const { budget, shell, page } = prepared().app;
  await page.setViewportSize({ width: 320, height: 200 });
  await budget.goto();
  await budget.category('Groceries').scrollIntoViewIfNeeded();
  await page.mouse.move(160, 100);
  await page.mouse.wheel(0, 100);
  await expect(page.getByRole('columnheader', { name: 'Available' })).toBeInViewport();
  await expect(shell.tabs).not.toBeInViewport();
  await expect(page.getByTestId('ready-to-assign')).not.toBeInViewport();
  await expect(page.getByRole('banner')).not.toBeInViewport();
});

test('shows the current page and targets in high contrast', async () => {
  const { budget, shell, page } = prepared().app;
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ forcedColors: 'active' });
  await budget.goto();
  await expect(shell.mainMenu.getByRole('link', { name: 'Budget' })).toHaveCSS(
    'outline-style',
    'solid',
  );
  await expect(page.getByRole('progressbar', { name: 'Target progress for Groceries' })).toHaveCSS(
    'border-top-style',
    'solid',
  );
});

test('opens panels without sliding them for someone who asks for less motion', async () => {
  const { page } = prepared().app;
  await page.emulateMedia({ forcedColors: 'none', reducedMotion: 'reduce' });
  await page.goto('/settings/accounts');
  await page.getByRole('button', { name: 'Add account' }).click();
  const panel = page.getByRole('dialog', { name: 'Add account' });
  await expect(panel).toBeVisible();
  expect(await panel.evaluate((element) => element.getAnimations({ subtree: true }).length)).toBe(
    0,
  );
});
