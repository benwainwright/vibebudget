import { expect, test } from '@playwright/test';
import { App } from './pages/app.ts';
import { Api, pounds } from './support.ts';

test('the admin adds a friend, who has a budget nobody else sees', async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  await api.call('POST', '/accounts', { name: 'Admin’s savings', type: 'savings', startingBalance: pounds(5000) });
  const admin = await App.signedIn(browser, api);
  await admin.page.goto('/');
  await admin.shell.goToSetting('Users');
  await admin.users.add('Sam', 'first password');

  // On the same device, straight after the admin signs out.
  await expect(admin.shell.account('Admin’s savings')).toBeVisible();
  await admin.shell.signOut();
  await admin.signIn.signIn('first password', 'sam');
  await expect(admin.shell.mainMenu).toBeVisible();
  await admin.shell.go('Accounts');
  await expect(admin.page.getByRole('heading', { name: 'Accounts' })).toBeVisible();
  await expect(admin.shell.account('Admin’s savings')).toHaveCount(0);

  // Monzo needs a client of their own.
  await admin.page.goto('/accounts/link');
  await expect(admin.page.getByText('developers.monzo.com')).toBeVisible();

  await admin.shell.goToSetting('Your account');
  await expect(admin.page.getByRole('link', { name: 'Users' })).toHaveCount(0);
  await admin.account.changePassword('first password', 'second password');
  await admin.reload();
  await expect(admin.shell.mainMenu).toBeVisible();
  await admin.shell.signOut();
  await admin.signIn.signIn('first password', 'Sam');
  await expect(admin.signIn.wrongPassword).toBeVisible();

  await admin.signIn.signIn();
  await expect(admin.shell.account('Admin’s savings')).toBeVisible();
  await admin.shell.goToSetting('Users');
  await admin.users.remove('Sam');
  await admin.shell.signOut();
  await admin.signIn.signIn('second password', 'Sam');
  await expect(admin.signIn.wrongPassword).toBeVisible();
  await admin.close();
});
