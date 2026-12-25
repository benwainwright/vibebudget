import { expect, test } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api, pounds } from './support.ts';

test.describe.configure({ mode: 'serial' });

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  await api.call({ method: 'POST', path: '/accounts', data: { name: 'Admin’s savings', type: 'savings', startingBalance: pounds(5000) } });
  const app = await signedIn({ browser, api });
  await app.page.goto('/');
  return { api, app };
});

test('the admin adds a friend, who has a budget nobody else sees', async () => {
  const { app: admin } = prepared();
  await admin.shell.goToSetting('Users');
  await admin.users.add('Sam', 'first password');

  await expect(admin.shell.account('Admin’s savings')).toBeVisible();
  await admin.shell.signOut();
  await admin.signIn.signIn('first password', 'sam');
  await expect(admin.shell.mainMenu).toBeVisible();
  await admin.shell.go('Accounts');
  await expect(admin.page.getByRole('heading', { name: 'Accounts' })).toBeVisible();
  await expect(admin.shell.account('Admin’s savings')).toHaveCount(0);

  await admin.page.goto('/accounts/link');
  await expect(admin.page.getByText('developers.monzo.com')).toBeVisible();
});

test('the friend changes their password, and can’t add users', async () => {
  const { app: admin } = prepared();
  await admin.shell.goToSetting('Your account');
  await expect(admin.page.getByRole('link', { name: 'Users' })).toHaveCount(0);
  await admin.account.changePassword('first password', 'second password');
  await admin.reload();
  await expect(admin.shell.mainMenu).toBeVisible();
  await admin.shell.signOut();
  await admin.signIn.signIn('first password', 'Sam');
  await expect(admin.signIn.wrongPassword).toBeVisible();
});

test('the admin removes the friend, who can’t sign in again', async () => {
  const { app: admin } = prepared();
  await admin.signIn.signIn();
  await expect(admin.shell.account('Admin’s savings')).toBeVisible();
  await admin.shell.goToSetting('Users');
  await admin.users.remove('Sam');
  await admin.shell.signOut();
  await admin.signIn.signIn('second password', 'Sam');
  await expect(admin.signIn.wrongPassword).toBeVisible();
});
