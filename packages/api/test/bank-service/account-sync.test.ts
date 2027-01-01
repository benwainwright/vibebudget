import { INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID } from '@budget/core';
import { afterEach, describe, expect, it, vi } from 'bun:test';
import { BankService } from '#src/bank-service/bank-service.ts';
import type { PotPayments } from '#src/monzo/pot-payments.ts';
import type { AccountReading, MonzoProvider, ReadInput } from '#src/monzo/provider.ts';
import type { ImportedTransaction } from '#src/repository/shared.ts';
import { captureLog } from '#test/support/captured-log.ts';
import { NOW } from '#test/support/now.ts';
import { perTest } from '#test/support/per-test.ts';
import { createRepository } from '#test/support/repository.ts';
import { deleteWhileUnlinked } from '#test/support/delete-while-unlinked.ts';

interface StubPot {
  id: string;
  name: string;
  balance: number;
  deleted: boolean;
}

const pot = (fields: Partial<StubPot> = {}): StubPot => ({ id: 'bills', name: 'Bills', balance: 0, deleted: false, ...fields });

const payment = (fields: Partial<ImportedTransaction> = {}): ImportedTransaction => ({
  importId: 'p',
  date: '2026-12-10',
  amount: -500,
  payee: 'Shop',
  memo: '',
  ...fields,
});

function stubBank() {
  const bank = {
    reading: { transactions: [], pending: [], balance: 0 } as AccountReading,
    pots: [] as StubPot[],
    potPayments: null as PotPayments | null,
    accounts: ['main'],
    potFailure: null as Error | null,
  };
  const monzo = {
    startLink: () => ({ url: 'https://monzo.test', externalId: 'redirect', accessExpiresAt: '2027-03-14T12:00:00.000Z', historyDays: 90 }),
    completeLink: () =>
      Promise.resolve({
        externalId: 'user',
        accounts: bank.accounts.map((externalId) => ({ externalId, name: externalId, currency: 'GBP' })),
      }),
    listAllPots: () => Promise.resolve(bank.pots),
    read: ({ accountId }: ReadInput) =>
      Promise.resolve(accountId === 'main' ? bank.reading : { transactions: [], pending: [], balance: 0 }),
    findPotPayments: () => (bank.potFailure ? Promise.reject(bank.potFailure) : Promise.resolve(bank.potPayments)),
  };
  return { bank, monzo: monzo as unknown as MonzoProvider };
}

const held = perTest(async () => {
  const { repository } = await createRepository();
  const { bank, monzo } = stubBank();
  return { repository, bank, service: new BankService({ repository, monzo, now: () => NOW }) };
});

async function link() {
  await held.service.startLink('https://budget.test');
  const [started] = await held.repository['database'].query.bankLinks.findMany();
  const { accountIds } = await held.service.completeLink(started!.id);
  return accountIds[0]!;
}

const account = async (name: string) => {
  const accounts = await held.repository.accounts.listAccounts();
  return accounts.find((candidate) => candidate.name === name)!;
};

const ledger = async (accountId: string) => {
  const items = await held.repository.transactions.listTransactions({ accountId });
  return items.map(({ payee, amount, date }) => ({ payee, amount, date }));
};

describe('an account’s balance at the bank', () => {
  it('counts every pending payment that’s in the ledger, money coming in too, but not one you deleted', async () => {
    held.bank.reading = { transactions: [payment({ importId: 'kept' })], pending: [], balance: 9500 };
    const id = await link();
    await held.repository.imports.importNew(id, [payment({ importId: 'other', amount: -50, payee: 'Deleted' })]);
    const items = await held.repository.transactions.listTransactions({ accountId: id });
    await deleteWhileUnlinked(held.repository, items.find(({ payee }) => payee === 'Deleted')!.id);
    held.bank.reading = {
      transactions: [],
      pending: [
        payment({ importId: 'out', amount: -300 }),
        payment({ importId: 'in', amount: 200, payee: 'Refund' }),
        payment({ importId: 'other', amount: -50 }),
      ],
      balance: 9500,
    };
    await held.service.syncAccount(id);
    expect(await held.repository.accounts.getAccount(id)).toMatchObject({ balance: 9400, bankBalance: 9400 });
  });

  it('leaves out what a pot still owes for payments not in the ledger', async () => {
    held.bank.pots = [pot({ balance: 5000 }), pot({ id: 'fun', name: 'Fun', balance: 700 })];
    held.bank.reading = {
      transactions: [payment({ importId: 'move', amount: -5000, potId: 'bills', potTransfer: true, potAccountId: 'bills-account' })],
      pending: [],
      balance: 0,
    };
    held.bank.potPayments = {
      settled: [],
      pending: [payment({ importId: 'card', amount: -150 }), payment({ importId: 'card2', amount: -50 })],
      others: [],
    };
    const id = await link();
    await held.service.syncAccount(id);
    const bills = await account('Bills');
    expect(bills).toMatchObject({ balance: 4800, bankBalance: 5000 });
    const [card] = await held.repository.transactions.listTransactions({ accountId: bills.id });
    await deleteWhileUnlinked(held.repository, card!.id);
    await held.service.syncAccount(id);
    const { bankBalance } = await account('Bills');
    expect(bankBalance).toBe(5000 - card!.amount);
    expect(await account('Fun')).toHaveProperty('bankBalance', 700);
  });
});

const synced = async (...transactions: ImportedTransaction[]) => {
  held.bank.pots = [pot(), pot({ id: 'fun', name: 'Fun' })];
  const id = await link();
  held.bank.reading = { transactions, pending: [], balance: 0 };
  await held.service.syncAccount(id, { full: true });
  const items = await ledger(id);
  return items.filter(({ amount }) => amount > 0);
};

describe('a bill paid from a pot', () => {
  const bill = payment({ importId: 'bill', amount: -900, payee: 'Power', potId: 'bills' });
  const withdrawal = (fields: Partial<ImportedTransaction> = {}) =>
    payment({ importId: 'move', amount: 900, payee: 'bills', potId: 'bills', potTransfer: true, ...fields });

  it('uses the bank’s own move from the pot when there is one', async () => {
    expect(await synced(bill, withdrawal({ date: '2026-12-13' }))).toEqual([{ payee: 'Transfer', amount: 900, date: '2026-12-13' }]);
  });

  it.each([
    ['too long after', { date: '2026-12-14' }],
    ['for another amount', { amount: 800 }],
    ['from another pot', { potId: 'fun' }],
  ])('is given a move of its own when the bank’s is %s', async (_why, fields) => {
    const moves = await synced(bill, withdrawal(fields));
    expect(moves).toHaveLength(2);
    expect(moves).toContainEqual({ payee: 'Transfer', amount: 900, date: '2026-12-10' });
  });

  it('is given only one move, however often it’s synced', async () => {
    expect(await synced(bill)).toHaveLength(1);
    const { id } = await account('main');
    await held.service.syncAccount(id, { full: true });
    expect(await ledger(id)).toHaveLength(2);
    const { id: bills } = await account('Bills');
    expect(await held.repository.transactions.listTransactions({ accountId: bills })).toMatchObject([
      { amount: -900, categoryId: TRANSFER_CATEGORY_ID },
    ]);
  });
});

describe('what a sync reports', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is new money in that’s income or a salary', async () => {
    const id = await link();
    const { id: salary } = await held.repository.schedules.createRecurring({
      name: 'Salary',
      frequency: 'monthly',
      amount: 1000,
      anchorDate: '2026-12-10',
      nextDate: null,
      endDate: null,
      categoryId: null,
      isSalary: true,
      query: 'payee = "ACME"',
    } as Parameters<typeof held.repository.schedules.createRecurring>[0]);
    await held.repository.schedules.createRecurring({
      name: 'Rent from Sam',
      frequency: 'monthly',
      amount: 400,
      anchorDate: '2026-12-10',
      nextDate: null,
      endDate: null,
      categoryId: null,
      isSalary: false,
      query: 'payee = "Sam"',
    } as Parameters<typeof held.repository.schedules.createRecurring>[0]);
    held.bank.reading = {
      transactions: [
        payment({ importId: 'pay', amount: 1000, payee: 'ACME' }),
        payment({ importId: 'back', amount: -1000, payee: 'ACME' }),
        payment({ importId: 'sam', amount: 400, payee: 'Sam' }),
        payment({ importId: 'bonus', amount: 70, payee: 'Bonus', categoryId: INCOME_CATEGORY_ID }),
      ],
      pending: [],
      balance: 0,
    };
    expect(await held.service.syncAccount(id)).toEqual({
      accountId: id,
      imported: 4,
      income: [
        { date: '2026-12-10', payee: 'ACME', amount: 1000 },
        { date: '2026-12-10', payee: 'Bonus', amount: 70 },
      ],
    });
    const items = await held.repository.transactions.listTransactions();
    expect(items.find(({ payee }) => payee === 'Sam')).not.toMatchObject({ recurringId: salary });
    expect(await held.service.syncAccount(id)).toEqual({ accountId: id, imported: 0 });
  });

  it('includes income that arrived even when a pot’s payments couldn’t be read', async () => {
    const income = payment({ importId: 'pay', amount: 1000, payee: 'ACME', categoryId: INCOME_CATEGORY_ID });
    const move = payment({ importId: 'move', potId: 'bills', potTransfer: true, potAccountId: 'bills-account' });
    held.bank.pots = [pot({ balance: 500 })];
    const id = await link();
    held.bank.reading = { transactions: [income, move], pending: [], balance: 500 };
    held.bank.potFailure = new Error('offline');
    expect(await held.service.syncAll()).toEqual([
      { accountId: id, imported: 0, income: [{ date: '2026-12-10', payee: 'ACME', amount: 1000 }], error: 'offline' },
    ]);
    held.bank.potFailure = null;
    expect(await held.service.syncAll()).toEqual([{ accountId: id, imported: 0 }]);
  });

  it('logs where the ledger and the bank differ since the day it asked from', async () => {
    held.bank.reading = {
      transactions: [
        payment({ importId: 'same' }),
        payment({ importId: 'changed', payee: 'Cafe' }),
        payment({ importId: 'gone', payee: 'Old' }),
      ],
      pending: [],
      balance: -1500,
    };
    const id = await link();
    await held.repository.transactionEdits.createTransaction({
      accountId: id,
      date: '2026-12-11',
      amount: -20,
      payee: 'Typed',
      memo: '',
      note: '',
      tags: [],
      categoryId: null,
      transferAccountId: null,
    });
    const lines = captureLog();
    held.bank.reading = {
      transactions: [
        payment({ importId: 'same' }),
        payment({ importId: 'changed', payee: 'Cafe', amount: -700 }),
        payment({ importId: 'new' }),
      ],
      pending: [],
      balance: -1700,
    };
    const items = await held.repository.transactions.listTransactions({ accountId: id });
    const old = items.find(({ payee }) => payee === 'Old');
    await deleteWhileUnlinked(held.repository, old!.id);
    held.bank.reading.transactions.push(payment({ importId: 'gone', payee: 'Old' }), payment({ importId: 'early', date: '2026-01-01' }));
    await held.service.syncAccount(id);
    const line = lines.find((logged) => logged.startsWith('[sync] Ledger and bank since'))!;
    const details = line.slice(line.indexOf('{'));
    expect(JSON.parse(details)).toEqual({
      accountId: id,
      since: '2026-12-09',
      balance: -2020,
      bankBalance: -1700,
      differences: [
        { in: 'ledger', importId: 'changed', date: '2026-12-10', amount: -500, payee: 'Cafe', bank: -700 },
        { in: 'ledger', importId: null, date: '2026-12-11', amount: -20, payee: 'Typed', bank: null },
        { in: 'bank', importId: 'gone', date: '2026-12-10', amount: -500, payee: 'Old' },
      ],
    });
  });
});

describe('a pot or payment called “Monzo pot”', () => {
  it('stays, and leaves the starting balance alone, however often it’s synced', async () => {
    held.bank.pots = [pot({ name: 'Monzo pot', balance: 5000 })];
    held.bank.reading = {
      transactions: [
        payment({ importId: 'shop' }),
        payment({ importId: 'move', amount: -5000, payee: 'Monzo pot', potId: 'bills', potTransfer: true }),
      ],
      pending: [],
      balance: 1000,
    };
    const id = await link();
    const items = await held.repository.transactions.listTransactions({ accountId: id });
    await held.repository.transactionEdits.updateTransaction(items.find(({ payee }) => payee === 'Shop')!.id, { payee: 'Monzo pot' });
    const before = await ledger(id);
    await held.service.syncAccount(id);
    await held.service.syncAccount(id, { full: true });
    expect(await ledger(id)).toEqual(before);
    expect(before).toHaveLength(3);
  });
});

describe('two syncs at once', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('add a new pot once', async () => {
    const id = await link();
    held.bank.pots = [pot()];
    await Promise.all([held.service.syncAccount(id), held.service.syncAccount(id)]);
    const accounts = await held.repository.accounts.listAccounts();
    expect(accounts.filter(({ name }) => name === 'Bills')).toHaveLength(1);
  });

  it('link an account once', async () => {
    await link();
    const [linked] = await held.repository.bankLinks.listLinkedAccounts();
    const input = { name: 'Joint', externalId: 'joint', currency: 'GBP', bankLinkId: linked!.bankLinkId };
    const ids = await Promise.all([
      held.repository.bankLinks.createLinkedAccount(input),
      held.repository.bankLinks.createLinkedAccount(input),
    ]);
    expect(ids[0]).toBe(ids[1]);
    expect(await account('Joint')).toHaveProperty('id', ids[0]);
  });

  it('count what a pot already held once in the starting balance', async () => {
    const { imports, statements } = held.repository;
    const importNew = imports.importNew.bind(imports);
    vi.spyOn(imports, 'importNew').mockImplementation(async (accountId, imported) => {
      if (imported.some(({ importId }) => importId.startsWith('pot-opening:'))) {
        await importNew(accountId, imported);
        await statements.adjustStartingBalance({ accountId, by: 5000, today: '2026-12-14' });
      }
      return importNew(accountId, imported);
    });
    held.bank.pots = [pot({ balance: 5000 })];
    const id = await link();
    expect(await held.repository.accounts.getAccount(id)).toHaveProperty('balance', 0);
    expect(await account('Bills')).toHaveProperty('balance', 5000);
  });
});

describe('the accounts with pots', () => {
  it('leave out those with none', async () => {
    held.bank.accounts = ['main', 'joint'];
    const id = await link();
    expect(await held.service.listAccountsWithPots()).toEqual([]);
    const [linked] = await held.repository.bankLinks.listLinkedAccounts();
    await held.repository.pots.savePotAccount({ id, bankLinkId: linked!.bankLinkId, currency: 'GBP' }, pot());
    const accounts = await held.service.listAccountsWithPots();
    expect(accounts.map((found) => found.id)).toEqual([id]);
  });
});
