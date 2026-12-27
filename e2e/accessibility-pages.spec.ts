import { expect, test } from '@playwright/test';
import { budgetOn, problemsOn, SCREENS } from './accessibility.ts';
import { EVERY_PAGE } from './every-page.ts';
import { openApp } from './open-app.ts';
import { prepare } from './prepare.ts';

for (const { screen, options } of SCREENS) {
  test.describe(`on a ${screen}`, () => {
    const prepared = prepare((fixtures) => budgetOn({ ...fixtures, options }));

    for (const path of EVERY_PAGE) {
      test(`anyone can use ${path}`, async () => {
        const { page } = prepared().app;
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeAttached();
        expect(await problemsOn(page)).toEqual([]);
      });
    }

    test('anyone can sign in', async ({ browser }) => {
      const app = await openApp(await browser.newContext(options));
      await app.page.goto('/');
      await expect(app.signIn.signInButton).toBeVisible();
      expect(await problemsOn(app.page)).toEqual([]);
      await app.signIn.signIn('wrong');
      await expect(app.signIn.wrongPassword).toBeVisible();
      expect(await problemsOn(app.page)).toEqual([]);
      await app.close();
    });

    test('anyone can read the getting started guide', async () => {
      const { page } = prepared().app;
      await page.goto('/guide.html');
      expect(await problemsOn(page)).toEqual([]);
    });
  });
}
