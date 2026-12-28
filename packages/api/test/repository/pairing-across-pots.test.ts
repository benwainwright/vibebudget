import { SPLIT_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { bankSends, inAccount, seeded, testApp, typeIn } from '#test/support/hand-entered-fixtures.ts';
import { perTest } from '#test/support/per-test.ts';

const pots = perTest(async () => {
  const parent = { id: seeded.bankAccount, bankLinkId: 'link', currency: 'GBP' };
  const save = (id: string, name: string) => testApp.repository.pots.savePotAccount(parent, { id, name, deleted: false });
  return { disposable: await save('pot_1', 'Disposable'), needs: await save('pot_2', 'Needs') };
});

const LONDIS = { date: '2026-12-15', amount: -879, payee: 'LONDIS', memo: '' };

const potSends = (importId: string, fields: Record<string, unknown> = {}) =>
  testApp.repository.imports.importSpending(pots.disposable, [{ importId, ...LONDIS, ...fields }]);

const pendingIn = (accountId: string, payment: Record<string, unknown> & { importId: string }) =>
  testApp.repository.pending.replacePending(accountId, [{ ...LONDIS, ...payment }]);

const typeLondis = async (fields: Record<string, unknown> = {}) => {
  const { body } = await typeIn({ date: '2026-12-15', amount: -879, payee: 'Londis', ...fields });
  return body;
};

const halves = () => [
  { categoryId: seeded.food, amount: -500 },
  { categoryId: seeded.fun, amount: -379 },
];

const now = (id: string) => testApp.repository.transactions.getTransaction(id);

describe('a payment typed in for the current account but paid from a pot', () => {
  it('becomes the pot’s when that arrives, keeping its split', async () => {
    const typed = await typeLondis({ categoryId: null, splits: halves() });
    expect(await potSends('b1')).toEqual([]);
    const paired = await now(typed.id);
    expect(paired).toMatchObject({
      accountId: pots.disposable,
      awaitingBank: false,
      source: 'bank',
      categoryId: SPLIT_CATEGORY_ID,
    });
    expect(paired.splits.map(({ amount }) => amount)).toEqual([-500, -379]);
    expect(await inAccount()).toEqual([]);
    expect(await potSends('b1')).toEqual([]);
  });

  it('becomes the pot’s at once when the bank sent that already', async () => {
    await potSends('b1');
    expect(await typeLondis()).toMatchObject({ accountId: pots.disposable, awaitingBank: false, categoryId: seeded.food });
  });

  it('is paired between pots, or from a pot to the current account, too', async () => {
    const inPot = await typeLondis({ accountId: pots.needs });
    await potSends('b1');
    expect(await now(inPot.id)).toMatchObject({ accountId: pots.disposable, awaitingBank: false });
    const paidFromMain = await typeLondis({ accountId: pots.needs, payee: 'Costa', amount: -300 });
    await bankSends('b2', { payee: 'COSTA', amount: -300 });
    expect(await now(paidFromMain.id)).toMatchObject({ accountId: seeded.bankAccount, awaitingBank: false });
  });

  it('pairs with the pot’s pending payment, whichever comes first, then settles there', async () => {
    const before = await typeLondis();
    await pendingIn(pots.disposable, { importId: 'p1' });
    expect(await now(before.id)).toMatchObject({ accountId: pots.disposable, pendingImportId: 'p1' });
    expect(await potSends('p1')).toEqual([]);
    expect(await now(before.id)).toMatchObject({ accountId: pots.disposable, awaitingBank: false });
    await pendingIn(pots.disposable, { importId: 'p2' });
    expect(await typeLondis()).toMatchObject({ accountId: pots.disposable, pendingImportId: 'p2' });
  });

  it.each([
    ['the amount', { amount: -900 }],
    ['the shop', { payee: 'COSTA' }],
  ])('waits when %s is different', async (_what, fields) => {
    const typed = await typeLondis();
    await pendingIn(pots.disposable, { importId: 'p1', ...fields });
    await potSends('b1', fields);
    expect(await now(typed.id)).toMatchObject({ accountId: seeded.bankAccount, awaitingBank: true });
  });

  it('is never paired with money moved out of a pot', async () => {
    const typed = await typeLondis({ payee: 'Current' });
    await testApp.repository.imports.importNew(pots.disposable, [
      { importId: 'move', ...LONDIS, payee: 'Current', transferAccountId: seeded.bankAccount },
    ]);
    expect(await now(typed.id)).toMatchObject({ accountId: seeded.bankAccount, awaitingBank: true });
  });
});

describe('when the current account and a pot both paid the same shop the same amount', () => {
  it('pairs one typed in later with the one in its own account', async () => {
    await potSends('pot');
    await bankSends('main', { ...LONDIS, date: '2026-12-16' });
    expect(await typeLondis()).toMatchObject({ accountId: seeded.bankAccount, awaitingBank: false, date: '2026-12-16' });
  });

  it('gives the bank’s payment the one typed in for its own account', async () => {
    const main = await typeLondis();
    const pot = await typeLondis({ accountId: pots.disposable, date: '2026-12-14' });
    await potSends('b1');
    expect(await now(pot.id)).toHaveProperty('awaitingBank', false);
    expect(await now(main.id)).toHaveProperty('awaitingBank', true);
  });

  it('pairs pending payments within each account before looking in others', async () => {
    await pendingIn(pots.disposable, { importId: 'pot' });
    await pendingIn(seeded.bankAccount, { importId: 'main' });
    expect(await typeLondis()).toMatchObject({ accountId: seeded.bankAccount, pendingImportId: 'main' });
    expect(await typeLondis()).toMatchObject({ accountId: pots.disposable, pendingImportId: 'pot' });
  });

  it('leaves one already paired with its own pending payment alone', async () => {
    await pendingIn(seeded.bankAccount, { importId: 'main' });
    const typed = await typeLondis();
    expect(await potSends('pot')).toEqual(['pot']);
    expect(await now(typed.id)).toMatchObject({ accountId: seeded.bankAccount, pendingImportId: 'main' });
  });
});
