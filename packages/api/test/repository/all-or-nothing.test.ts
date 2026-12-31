import { TRANSFER_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'bun:test';
import { readAllTables } from '#test/support/all-tables.ts';
import { bankSends, seeded, testApp, typeIn } from '#test/support/hand-entered-fixtures.ts';
import { whileRefusing, type Write } from '#test/support/refuse-writes.ts';

const TODAY = '2026-12-14';

const spend = (fields: Record<string, unknown> = {}) =>
  testApp.call.body('POST', '/transactions', { accountId: seeded.cashAccount, date: TODAY, amount: -900, payee: 'Shop', ...fields });

const transferOut = () => spend({ categoryId: TRANSFER_CATEGORY_ID, transferAccountId: seeded.bankAccount });

const splitOff = (categoryId: string, amount: number) => ({ categoryId, amount, payee: '', transferAccountId: null });

const buildParts = () => [splitOff(seeded.food, -400), { ...splitOff(TRANSFER_CATEGORY_ID, -500), transferAccountId: seeded.bankAccount }];

const waitForBank = async () => {
  const { body: typed } = await typeIn({
    payee: 'Zed',
    splits: [
      { categoryId: seeded.food, amount: -1000 },
      { categoryId: seeded.fun, amount: -250 },
    ],
  });
  await bankSends('z1', { payee: 'QUITE ANOTHER NAME', amount: -1300 });
  const options = await testApp.repository.typedIn.pairOptions(typed.id);
  return { typedId: typed.id, bankId: options[0]!.id };
};

const savePot = async () => {
  const { pots, transactionEdits } = testApp.repository;
  const potId = await pots.savePotAccount(
    { id: seeded.bankAccount, bankLinkId: 'link', currency: 'GBP' },
    { id: 'pot', name: 'Holiday', deleted: false },
  );
  await transactionEdits.createTransaction({
    accountId: seeded.bankAccount,
    date: TODAY,
    amount: -100,
    payee: '',
    memo: '',
    note: '',
    tags: [],
    transferAccountId: potId,
  } as never);
  return potId;
};

const addGym = (extra: Record<string, unknown> = {}) =>
  testApp.call.body('POST', '/recurring', {
    name: 'Gym',
    frequency: 'monthly',
    query: 'payee = Gym',
    amount: -900,
    anchorDate: '2026-12-08',
    ...extra,
  });

type Work = () => Promise<unknown>;

const CASES: [string, Write, () => Promise<Work>][] = [
  [
    'typing in a split',
    'insert on transaction_splits',
    () =>
      Promise.resolve(() =>
        testApp.repository.typedIn.addByHand({
          accountId: seeded.cashAccount,
          date: TODAY,
          amount: -900,
          payee: 'Shop',
          note: '',
          tags: [],
          splits: buildParts(),
        } as never),
      ),
  ],
  [
    'pairing',
    'insert on transaction_splits',
    async () => {
      const { typedId, bankId } = await waitForBank();
      const splits = [splitOff(seeded.food, -1000), splitOff(seeded.fun, -300)];
      return () => testApp.repository.typedIn.pair({ typedId, bankId, splits });
    },
  ],
  [
    'adding a transfer',
    'update on transactions',
    () =>
      Promise.resolve(() =>
        testApp.repository.transactionEdits.createTransaction({
          accountId: seeded.cashAccount,
          date: TODAY,
          amount: -900,
          payee: '',
          memo: '',
          note: '',
          tags: [],
          transferAccountId: seeded.bankAccount,
        } as never),
      ),
  ],
  [
    'making a split a transfer',
    'insert on transactions',
    async () => {
      const { id } = await spend();
      await testApp.repository.splits.splitTransaction(id, [splitOff(seeded.food, -400), splitOff(seeded.fun, -500)]);
      return () => testApp.repository.transactionEdits.updateTransaction(id, { transferAccountId: seeded.bankAccount });
    },
  ],
  [
    'splitting a transfer',
    'insert on transaction_splits',
    async () => {
      const { id } = await transferOut();
      return () => testApp.repository.splits.splitTransaction(id, buildParts());
    },
  ],
  [
    'deleting a transfer',
    'delete on transactions',
    async () => {
      const { id } = await spend();
      await bankSends('b1', { amount: 900, date: TODAY });
      await testApp.repository.transactionEdits.updateTransaction(id, { transferAccountId: seeded.bankAccount });
      return () => testApp.repository.transactionEdits.deleteTransaction(id);
    },
  ],
  [
    'counting money put in a pot as spent',
    'update on transactions',
    async () => {
      const potId = await savePot();
      return () => testApp.repository.pots.setPotSpending(potId, seeded.food);
    },
  ],
  [
    'merging payees',
    'insert on rules',
    async () => {
      await spend({ payee: 'Shop Ltd' });
      await testApp.repository.payees.setPayeeTags({ payee: 'Shop Ltd', tags: ['treats'] });
      return () => testApp.repository.payees.mergePayees({ payees: ['Shop Ltd'], name: 'Shop', addRules: true });
    },
  ],
  [
    'matching an overdue payment',
    'update on transactions',
    async () => {
      const { id: recurringId } = await addGym({ categoryId: seeded.fun });
      const { id: transactionId } = await spend({ payee: 'Fitness' });
      return () => testApp.repository.schedulePayments.settlePayment({ recurringId, due: '2026-12-08', today: TODAY, transactionId });
    },
  ],
  [
    'unlinking an account',
    'delete on bank_links',
    () => Promise.resolve(() => testApp.repository.bankLinks.unlinkAccount(seeded.bankAccount)),
  ],
  [
    'adding an account',
    'insert on transactions',
    () =>
      Promise.resolve(() =>
        testApp.repository.accounts.createAccount(
          { name: 'New', type: 'current', onBudget: true, currency: 'GBP', startingBalance: 500, withdrawalsFrom: null } as never,
          TODAY,
        ),
      ),
  ],
  [
    'changing an account',
    'insert on withdrawal_categories',
    () =>
      Promise.resolve(() =>
        testApp.repository.accounts.updateAccount(seeded.cashAccount, {
          changes: { name: 'Wallet', withdrawalsFrom: seeded.food },
          today: TODAY,
        }),
      ),
  ],
  [
    'deleting an account',
    'delete on bank_links',
    async () => {
      await savePot();
      await transferOut();
      return () => testApp.repository.accounts.deleteAccount(seeded.bankAccount);
    },
  ],
  [
    'applying rules',
    'insert on transactions',
    async () => {
      const [{ id: first }, { id: second }] = [await spend(), await spend({ payee: 'Cafe' })];
      return () =>
        testApp.repository.rules.saveLinks([
          { recurringId: null, id: first, categoryId: seeded.food },
          { recurringId: null, id: second, categoryId: TRANSFER_CATEGORY_ID, transferAccountId: seeded.bankAccount },
        ]);
    },
  ],
  [
    'adding earlier pot moves',
    'insert on settings',
    () =>
      Promise.resolve(() =>
        testApp.repository.statements.addEarlierPotMoves(seeded.cashAccount, [
          { importId: 'm1', date: '2026-12-01', amount: -500, payee: 'Pot', memo: '', potTransfer: true },
        ]),
      ),
  ],
];

describe('a change made in several steps', () => {
  it.each(CASES)('is made whole or not at all: %s', async (...[, write, prepare]) => {
    const work = await prepare();
    const before = await readAllTables(testApp.repository);
    await expect(whileRefusing({ repository: testApp.repository, write, work })).rejects.toThrow();
    expect(await readAllTables(testApp.repository)).toEqual(before);
    await work();
    expect(await readAllTables(testApp.repository)).not.toEqual(before);
  });
});
