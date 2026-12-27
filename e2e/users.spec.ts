import { expect, test } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api, pounds } from './support.ts';

test.describe.configure({ mode: 'serial' });

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  await api.call({
    method: 'POST',
    path: '/accounts',
    data: { name: 'Admin’s savings', type: 'savings', startingBalance: pounds(5000) },
  });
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
  await admin.shell.goToSetting('Accounts');
  await expect(admin.page.getByRole('heading', { name: 'Accounts', level: 1 })).toBeVisible();
  await expect(admin.shell.account('Admin’s savings')).toHaveCount(0);

  await admin.page.getByRole('link', { name: 'Link Monzo' }).click();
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

test('the friend sets up their own Monzo client, and signs in with a new name', async () => {
  const { app: friend } = prepared();
  await friend.signIn.signIn('second password', 'Sam');
  await friend.shell.goToSetting('Your account');
  await expect(friend.page.getByText('Set up Monzo')).toBeVisible();
  await friend.account.setUpMonzo('sams-client', 'sams-secret');
  await expect(friend.page.getByText('Change your Monzo client')).toBeVisible();

  await friend.account.changeName('Samuel');
  await friend.shell.signOut();
  await friend.signIn.signIn('second password', 'Sam');
  await expect(friend.signIn.wrongPassword).toBeVisible();
  await friend.signIn.signIn('second password', 'samuel');
  await expect(friend.shell.mainMenu).toBeVisible();
  await friend.shell.signOut();
});

test('the admin resets the friend’s password, and the old one stops working', async () => {
  const { app: admin } = prepared();
  await admin.signIn.signIn();
  await admin.shell.goToSetting('Users');
  await admin.users.resetPassword('Samuel', 'third password');
  await admin.shell.signOut();
  await admin.signIn.signIn('second password', 'Samuel');
  await expect(admin.signIn.wrongPassword).toBeVisible();
  await admin.signIn.signIn('third password', 'Samuel');
  await expect(admin.shell.mainMenu).toBeVisible();
  await admin.shell.signOut();
});

test('the admin removes the friend, who can’t sign in again', async () => {
  const { app: admin } = prepared();
  await admin.signIn.signIn();
  await expect(admin.shell.account('Admin’s savings')).toBeVisible();
  await admin.shell.goToSetting('Users');
  await admin.users.remove('Samuel');
  await admin.shell.signOut();
  await admin.signIn.signIn('third password', 'Samuel');
  await expect(admin.signIn.wrongPassword).toBeVisible();
});
