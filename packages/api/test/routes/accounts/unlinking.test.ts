import { TRANSFER_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { linkMonzo } from '#test/support/link-monzo.ts';
import { anyText } from '#test/support/matchers.ts';
import { monzoApp } from '#test/support/pots-fixtures.ts';

const linkedWithPending = async () => {
  const accountId = await linkMonzo(monzoApp);
  const linkedAccountsResult = await monzoApp.repository.bankLinks.linkedAccounts();
  const [linkId] = linkedAccountsResult.map((account) => account.bankLinkId);
  const { items } = await monzoApp.call.body('GET', '/transactions');
  const before = items.length;

  expect(await monzoApp.call.body('GET', '/pending')).toEqual([
    {
      accountId,
      importId: anyText,
      date: anyText,
      amount: -350,
      payee: 'Coffee Cart',
      bankPayee: 'Coffee Cart',
      memo: '',
      categoryId: null,
      transferAccountId: null,
      chosen: false,
      recurringId: null,
    },
  ]);
  expect(await monzoApp.call.body('GET', `/pending?accountId=${accountId}`)).toHaveLength(1);
  expect(await monzoApp.call.body('GET', '/pending?accountId=other')).toEqual([]);
  return { accountId, before, linkId };
};

describe('unlinking and deleting accounts', () => {
  it('unlinks an account, keeping it and its transactions, and forgets the bank access', async () => {
    const { accountId, before, linkId } = await linkedWithPending();
    const unlinked = await monzoApp.call.body('POST', `/accounts/${accountId}/unlink`);
    expect(await monzoApp.call.body('GET', '/pending')).toEqual([]);
    expect(unlinked).toMatchObject({ id: accountId, bank: null, balance: 120_790 });
    const accounts = await monzoApp.call.body('GET', '/accounts');
    expect(accounts.map((account) => account.bank)).toEqual([null, null, null, null]);
    expect(await monzoApp.call.body('GET', '/transactions')).toHaveProperty('items.length', before);
    await expect(monzoApp.repository.bankLinks.getBankLink(linkId as string)).rejects.toThrow(
      /not found/,
    );
    expect(await monzoApp.repository.bankLinks.getBankToken(linkId as string)).toBeNull();
    expect(await monzoApp.call.body('GET', '/pots')).toHaveProperty('accounts', []);
    expect(await monzoApp.call.status('POST', `/accounts/${accountId}/sync`)).toBe(404);

    expect(await monzoApp.call.status('POST', `/accounts/${accountId}/unlink`)).toBe(200);
    expect(await monzoApp.call.status('POST', '/accounts/missing/unlink')).toBe(404);

    expect(await linkMonzo(monzoApp)).toBe(accountId);
    expect(await monzoApp.call.body('GET', '/accounts')).toHaveLength(4);
  });

  it('keeps the bank access while another account still uses it', async () => {
    const accountId = await linkMonzo(monzoApp);
    const linkedAccountsResult = await monzoApp.repository.bankLinks.linkedAccounts();
    const [linkId] = linkedAccountsResult.map((account) => account.bankLinkId);
    await monzoApp.repository.bankLinks.createLinkedAccount({
      externalId: 'acc_second',
      name: 'Second',
      currency: 'GBP',
      bankLinkId: linkId as string,
    });
    await monzoApp.call('POST', `/accounts/${accountId}/unlink`);
    expect(await monzoApp.repository.bankLinks.getBankLink(linkId as string)).toHaveProperty(
      'id',
      linkId,
    );
  });

  it('deletes a linked account with its transactions and bank access', async () => {
    const accountId = await linkMonzo(monzoApp);
    const linkedAccountsResult = await monzoApp.repository.bankLinks.linkedAccounts();
    const [linkId] = linkedAccountsResult.map((account) => account.bankLinkId);
    const manual = await monzoApp.call.body('POST', '/accounts', { name: 'Cash', type: 'cash' });
    const accounts = await monzoApp.call.body('GET', '/accounts');
    const pot = accounts.find((account) => account.name === 'Holiday');
    const toPot = await monzoApp.call.body('POST', '/transactions', {
      accountId: manual.id,
      date: '2026-12-14',
      amount: -500,
      payee: 'Pot',
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: pot!.id,
    });
    expect(await monzoApp.call.status('DELETE', `/accounts/${accountId}`)).toBe(200);
    expect(await monzoApp.call.body('GET', `/transactions?accountId=${manual.id}`)).toHaveProperty(
      'items',
      [expect.objectContaining({ id: toPot.id, categoryId: null, transferAccountId: null })],
    );
    const updatedAccounts = await monzoApp.call.body('GET', '/accounts');
    expect(updatedAccounts.map((account) => account.id)).toEqual([manual.id]);
    await expect(monzoApp.repository.bankLinks.getBankLink(linkId as string)).rejects.toThrow(
      /not found/,
    );
  });
});
