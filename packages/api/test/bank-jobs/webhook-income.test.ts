import { INCOME_CATEGORY_ID } from '@budget/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { queryOf } from '#test/support/query-of.ts';
import { link, monzoApp, send } from '#test/support/webhooks-fixtures.ts';

const raiseExpected = async () => {
  const { id: groupId } = await monzoApp.call.body('POST', '/groups', { name: 'All' });
  const category = async (name: string) => {
    const category = await monzoApp.call.body('POST', '/categories', { groupId, name });
    return category.id;
  };
  const [expenses, savings] = [await category('Expenses'), await category('Savings')];
  await monzoApp.call('PUT', `/budget/2026-12/categories/${savings}/target`, {
    amount: 100_000_000,
  });
  await monzoApp.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
  const { id } = await monzoApp.call.body('POST', '/recurring', {
    name: 'Salary',
    frequency: 'monthly',
    amount: 300_000,
    anchorDate: '2026-12-18',
    categoryId: INCOME_CATEGORY_ID,
    isSalary: true,
    query: 'payee ~ "acme payroll" and amount >= 2700 and amount <= 3300',
  });
  const splits = [
    { categoryId: INCOME_CATEGORY_ID, amount: 300_000 },
    { categoryId: expenses, amount: 140_000 },
  ];
  expect(
    await monzoApp.call.status('PUT', `/recurring/${id}/changes/2026-12-18`, {
      date: '2026-12-14',
      amount: 440_000,
      splits,
    }),
  ).toBe(200);
  return { id, expenses };
};

const settled = (id: string, description: string) =>
  send({
    type: 'transaction.created',
    data: {
      account_id: 'acc_mock_monzo',
      id,
      amount: 10_000,
      created: '2026-12-14T09:00:00Z',
      description,
      settled: '2026-12-14T09:00:00Z',
    },
  });

describe('Monzo webhooks', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('counts money coming in as income, for auto budget', async () => {
    const accountId = await link();
    await monzoApp.call('POST', '/rules', {
      name: 'Bonus',
      query: queryOf([{ type: 'text', field: 'payee', operator: 'contains', value: 'bonus' }]),
      categoryId: INCOME_CATEGORY_ID,
    });
    const recorded = vi.spyOn(monzoApp.bank, 'recordFromBank');
    await settled('tx_gift', 'GIFT');
    await settled('tx_bonus', 'BONUS');
    expect(
      await Promise.all(recorded.mock.results.map((result) => result.value as Promise<unknown>)),
    ).toEqual([
      { accountId, imported: 1 },
      { accountId, imported: 1, income: [{ date: '2026-12-14', payee: 'BONUS', amount: 10_000 }] },
    ]);
  });

  it('doesn’t count money going out as income, even from Ready to Assign', async () => {
    const accountId = await link();
    await monzoApp.call('POST', '/rules', {
      name: 'Tax',
      query: 'payee ~ hmrc',
      categoryId: INCOME_CATEGORY_ID,
    });
    const recorded = vi.spyOn(monzoApp.bank, 'recordFromBank');
    await send({
      type: 'transaction.created',
      data: {
        account_id: 'acc_mock_monzo',
        id: 'tx_tax',
        amount: -10_000,
        created: '2026-12-14T09:00:00Z',
        description: 'HMRC',
        settled: '2026-12-14T09:00:00Z',
      },
    });
    expect(await recorded.mock.results[0]?.value).toEqual({ accountId, imported: 1 });
  });

  it('splits pay that comes early with expenses in it, before auto budget shares out the rest', async () => {
    await link();
    const { id, expenses } = await raiseExpected();
    const { readyToAssign: before } = await monzoApp.call.body('GET', '/budget/2026-12');

    const data = {
      account_id: 'acc_mock_monzo',
      id: 'tx_pay',
      amount: 441_250,
      created: '2026-12-14T06:00:00Z',
      description: 'ACME PAYROLL',
    };
    await send({ type: 'transaction.created', data: { ...data, settled: '2026-12-14T06:00:00Z' } });
    const { items } = await monzoApp.call.body('GET', '/transactions?q=payee ~ "acme payroll"');
    const [salary] = items;
    expect(salary).toMatchObject({
      categoryId: 'split',
      recurringId: id,
      splits: [{ amount: 301_250 }, { categoryId: expenses, amount: 140_000 }],
    });
    const budget = await monzoApp.call.body('GET', '/budget/2026-12');
    const available = Object.fromEntries(
      budget.groups[0]!.categories.map((line) => [line.name, line.available]),
    );
    expect(available).toEqual({ Expenses: 0, Savings: before + 441_250 });
    const { runs } = await monzoApp.call.body('GET', '/budget/auto/runs');
    expect(runs[0]!.outcome!.steps[0]).toMatchObject({
      categoryName: 'Expenses',
      amount: -140_000,
      reason: { kind: 'overfunded', goal: 0 },
    });
    expect(budget.readyToAssign).toBe(0);
  });
});
