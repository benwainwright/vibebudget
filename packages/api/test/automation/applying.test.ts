import { SPLIT_CATEGORY_ID, TRANSFER_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { Automation } from '#src/automation/automation.ts';
import type { ImportedTransaction } from '#src/repository/shared.ts';
import { seed as seedAutomation, testApp } from '#test/support/automation-fixtures.ts';
import { perTest } from '#test/support/per-test.ts';

const held = perTest(async () => ({
  automation: new Automation(testApp.repository),
  ...(await seedAutomation()),
}));

const rule = (name: string, fields: Record<string, unknown>) =>
  testApp.call.body('POST', '/rules', { name, query: `payee ~ "${name}"`, ...fields });

const schedule = async (name: string, fields: Record<string, unknown> = {}) => {
  const { id } = await testApp.call.body('POST', '/recurring', {
    name,
    frequency: 'monthly',
    amount: -1000,
    anchorDate: '2026-12-01',
    query: `payee ~ "${name}"`,
    ...fields,
  });
  return id;
};

const reload = (id: string) => testApp.repository.transactions.getTransaction(id);

const imported = (fields: Partial<ImportedTransaction> = {}): ImportedTransaction => ({
  importId: 'p1',
  date: '2026-12-01',
  amount: -1000,
  payee: 'Gym',
  memo: '',
  ...fields,
});

describe('applying rules and schedules', () => {
  it('counts each kind of change it made', async () => {
    const { automation, spend, snacks } = held;
    await schedule('Pool');
    await spend('Cafe', -300);
    await spend('TESCO 1', -300);
    await spend('Unknown', -300);
    expect(await automation.apply()).toEqual({ categorised: 0, linked: 0, renamed: 0, memos: 0 });
    await spend('Pool', -1000);
    await rule('Cafe', { categoryId: snacks });
    await rule('TESCO', { payee: 'Tesco' });
    await rule('Tesco', { memo: 'groceries' });
    expect(await automation.apply()).toEqual({ categorised: 1, linked: 1, renamed: 1, memos: 1 });
    expect(await automation.apply()).toEqual({ categorised: 0, linked: 0, renamed: 0, memos: 0 });
  });

  it('leaves alone a category chosen by hand, a split and a transfer', async () => {
    const { automation, spend, snacks, rent, groceries, account } = held;
    const chosen = await spend('Shop', -1000);
    await testApp.call('PATCH', `/transactions/${chosen.id}`, { categoryId: rent });
    const split = await spend('Shop', -1000);
    await testApp.repository.splits.splitTransaction(split.id, [
      { categoryId: rent, amount: -400, payee: '', transferAccountId: null },
      { categoryId: groceries, amount: -600, payee: '', transferAccountId: null },
    ]);
    const { id: savings } = await testApp.call.body('POST', '/accounts', {
      name: 'Savings',
      type: 'savings',
    });
    const { id: joint } = await testApp.call.body('POST', '/accounts', {
      name: 'Joint',
      type: 'current',
    });
    const move = await spend('Shop', -1000);
    await testApp.call('PATCH', `/transactions/${move.id}`, { transferAccountId: savings });
    const plain = await spend('Shop', -1000);
    await rule('Shop', { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: joint });
    await automation.apply();
    expect(await reload(chosen.id)).toHaveProperty('categoryId', rent);
    expect(await reload(split.id)).toHaveProperty('categoryId', SPLIT_CATEGORY_ID);
    expect(await reload(move.id)).toHaveProperty('transferAccountId', savings);
    expect(await reload(plain.id)).toMatchObject({
      accountId: account.id,
      transferAccountId: joint,
    });
    const { id: snacking } = await rule('Shop again', {
      query: 'payee ~ "Shop"',
      categoryId: snacks,
    });
    expect(await automation.recategorise(snacking)).toBe(0);
  });

  it('gives an old rule’s transactions to only the rule asked for', async () => {
    const { automation, spend, snacks, groceries } = held;
    const [cafe, shop] = [await spend('Cafe', -300), await spend('Shop', -300)];
    await rule('Cafe', { categoryId: snacks });
    const { id: shops } = await rule('Shop', { categoryId: snacks });
    await automation.apply();
    await testApp.call('PATCH', `/rules/${shops}`, { categoryId: groceries });
    expect(await automation.recategorise(shops)).toBe(1);
    expect(await automation.recategorise('missing')).toBe(0);
    expect(await reload(cafe.id)).toHaveProperty('categoryId', snacks);
    expect(await reload(shop.id)).toHaveProperty('categoryId', groceries);
  });

  it('uses only schedules, not rules, when a schedule changes', async () => {
    const { automation, spend, snacks } = held;
    const [gym, cafe] = [await spend('Gym', -1000), await spend('Cafe', -300)];
    const id = await schedule('Gym');
    await rule('Cafe', { categoryId: snacks });
    await rule('Gym', { categoryId: snacks });
    expect(await automation.relink(id)).toEqual({
      categorised: 0,
      linked: 1,
      renamed: 0,
      memos: 0,
    });
    expect(await reload(gym.id)).toMatchObject({ recurringId: id, categoryId: null });
    expect(await reload(cafe.id)).toHaveProperty('categoryId', null);
  });

  it('gives pending payments their schedule and category, keeping a schedule they have', async () => {
    const { automation, account, snacks } = held;
    const { pending } = testApp.repository;
    const [gym, pool] = [await schedule('Gym', { categoryId: snacks }), await schedule('Pool')];
    await pending.replacePending(account.id, [
      imported(),
      imported({ importId: 'p2', recurringId: pool }),
      imported({ importId: 'p3', payee: 'Unknown', categoryId: snacks }),
    ]);
    expect(await automation.apply()).toMatchObject({ categorised: 2 });
    const listed = await pending.listPending();
    expect(
      listed.map(({ importId, categoryId, recurringId }) => [importId, categoryId, recurringId]),
    ).toEqual([
      ['p1', snacks, gym],
      ['p2', snacks, pool],
      ['p3', snacks, null],
    ]);
  });

  it('shows ten of the transactions a rule would match, and counts them all', async () => {
    const { automation, account } = held;
    const payments = Array.from({ length: 12 }, (_item, index) =>
      imported({ importId: `p${String(index)}` }),
    );
    await testApp.repository.imports.importNew(account.id, payments);
    const { count, examples } = await automation.preview('payee = "Gym"');
    expect(count).toBe(12);
    expect(examples).toHaveLength(10);
  });
});

describe('payments as they’re imported', () => {
  it('keep a category they came with, and otherwise take a rule’s, transfers included', async () => {
    const { automation, account, snacks, groceries } = held;
    const { id: savings } = await testApp.call.body('POST', '/accounts', {
      name: 'Savings',
      type: 'savings',
    });
    await rule('Gym', { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: savings });
    await rule('Cafe', { categoryId: snacks });
    const prepared = await automation.forImport(account.id, [
      imported(),
      imported({ categoryId: groceries }),
      imported({ payee: 'Cafe' }),
      imported({ payee: 'Unknown' }),
    ]);
    expect(
      prepared.map(({ categoryId, transferAccountId }) => [categoryId, transferAccountId]),
    ).toEqual([
      [TRANSFER_CATEGORY_ID, savings],
      [groceries, null],
      [snacks, null],
      [null, null],
    ]);
  });

  it('otherwise take the category last given to that payee', async () => {
    const { automation, account, snacks, groceries, spend } = held;
    const earlier = await spend('Gym', -500);
    await testApp.call('PATCH', `/transactions/${earlier.id}`, { categoryId: snacks });
    const prepared = await automation.forImport(account.id, [
      imported({ payee: 'GYM' }),
      imported({ categoryId: groceries }),
    ]);
    expect(prepared.map(({ categoryId }) => categoryId)).toEqual([snacks, groceries]);
  });
});

describe('a schedule’s summary', () => {
  it('goes by its latest payment, and the latest matched by hand', async () => {
    const { automation, account } = held;
    const { schedulePayments, imports } = testApp.repository;
    const id = await schedule('Gym', { anchorDate: '2026-09-01' });
    const dismiss = (due: string) =>
      schedulePayments.settlePayment({
        recurringId: id,
        due,
        today: '2026-12-14',
        transactionId: null,
      });
    await dismiss('2026-09-01');
    await dismiss('2026-10-01');
    await imports.importNew(account.id, [imported({ date: '2026-11-01', recurringId: id })]);
    const [summary] = await automation.recurringSummaries('2026-12-14');
    expect(summary).toMatchObject({
      matched: 1,
      lastDate: '2026-11-01',
      lastAmount: -1000,
      nextDue: '2026-12-01',
      next: { due: '2026-12-01', date: '2026-12-01', amount: -1000 },
      settledByHand: { date: '2026-10-01', dismissed: true },
    });
  });

  it('has nothing next once it has ended', async () => {
    const { automation } = held;
    const id = await schedule('Gym', { anchorDate: '2026-01-01', frequency: 'once' });
    const { schedulePayments } = testApp.repository;
    await schedulePayments.settlePayment({
      recurringId: id,
      due: '2026-01-01',
      today: '2026-12-14',
      transactionId: null,
    });
    const [summary] = await automation.recurringSummaries('2026-12-14');
    expect(summary).toMatchObject({ next: null, nextDue: null });
  });

  it('is suggested no more once dismissed, however often', async () => {
    const { automation } = held;
    await automation.dismissSuggestion('gym');
    await automation.dismissSuggestion('gym');
    await automation.dismissSuggestion('pool');
    expect(await testApp.repository.settings.getSetting('dismissedScheduleSuggestions')).toEqual([
      'gym',
      'pool',
    ]);
  });
});
