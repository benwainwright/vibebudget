import { INCOME_CATEGORY_ID, compareText, TRANSFER_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'bun:test';
import { OWNER_ID, buildWebhookSecret } from '#src/auth.ts';
import { linkMonzo } from '#test/support/link-monzo.ts';
import { textMatching } from '#test/support/matchers.ts';
import { perTest } from '#test/support/per-test.ts';
import { createTestApp } from '#test/support/test-app.ts';

interface Item {
  id: string;
  payee: string;
  amount: number;
  categoryId: string | null;
  transferAccountId: string | null;
}
interface Pot {
  id: string;
  name: string;
  onBudget: boolean;
  balance: number;
  pot: { potId: string; spentOn: string | null };
}

const BILLS = 'pot_mock_bills';
const MONTH = '2026-12';

const moves = { made: 0 };

const pot = async (name = 'Bills') => {
  const accounts = await monzoApp.call.body('GET', '/accounts');
  return accounts.find((account) => Boolean(account.pot) && account.name === name) as Pot;
};

const ledger = async (accountId: string) => {
  const { items } = await monzoApp.call.body('GET', `/transactions?accountId=${accountId}`);
  return items as Item[];
};
const mainSides = async () => {
  const { id } = await pot();
  const ledgerResult = await ledger(seeded.monzo);
  return ledgerResult.filter((item) => item.transferAccountId === id);
};
async function move(amount: number) {
  moves.made += 1;
  await monzoApp.bank.movePot({ accountId: seeded.monzo, potId: BILLS, amount, dedupeId: `move-${String(moves.made)}` });
  await monzoApp.call('POST', `/accounts/${seeded.monzo}/sync`);
}
const spendOn = async (categoryId: string | null, name = 'Bills') => {
  const { id } = await pot(name);
  return monzoApp.call('PUT', `/accounts/${id}/spent-on`, { categoryId });
};
const budget = async () => await monzoApp.call.body('GET', `/budget/${MONTH}`);
const activity = async (id: string): Promise<number> => {
  const { groups } = await budget();
  return groups.flatMap((group) => group.categories).find((category) => category.id === id)!.activity;
};

const monzoApp = perTest(() => createTestApp({ cronSecret: 'cron-secret' }));

const seeded = perTest(async () => {
  const monzo = await linkMonzo(monzoApp);
  const group = await monzoApp.call.body('POST', '/groups', { name: 'Savings' });
  const category = await monzoApp.call.body('POST', '/categories', { groupId: group.id, name: 'Investments' });
  const invest = category.id;
  const updatedCategory = await monzoApp.call.body('POST', '/categories', { groupId: group.id, name: 'Other' });
  const other = updatedCategory.id;
  return { monzo, invest, other };
});

const spentOnInvesting = async () => {
  await move(300);
  await move(-300);
  await move(100);
  const { readyToAssign: before } = await budget();
  const { body } = await spendOn(seeded.invest);
  expect(body).toMatchObject({ onBudget: false, balance: 100, pot: { potId: BILLS, spentOn: seeded.invest } });
  expect(await activity(seeded.invest)).toBe(-100);
  return before;
};

const splitWithPot = async () => {
  const { id: account } = await monzoApp.call.body('POST', '/accounts', { name: 'Cash card', type: 'current', startingBalance: 0 });
  const shop = { accountId: account, date: `${MONTH}-14`, amount: -100, payee: 'Shop' };
  const { id } = await monzoApp.call.body('POST', '/transactions', shop);
  const { id: potId } = await pot();
  const splits = [
    { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: potId, amount: -40 },
    { categoryId: seeded.other, amount: -60 },
  ];
  const saved = await monzoApp.call('PUT', `/transactions/${id}/splits`, { splits });
  expect(saved).toMatchObject({ status: 200, body: { splits } });
  return { id, splits };
};

const refused = (response: { status: number; body: unknown }, message: RegExp) => {
  expect(response).toMatchObject({ status: 400, body: { error: textMatching(message) } });

  return Promise.resolve();
};

describe('a pot whose money counts as spent', () => {
  it('counts what’s in it already, then what goes in and comes out, and leaves the budget', async () => {
    const before = await spentOnInvesting();
    const mainSidesResult = await mainSides();
    expect(mainSidesResult.map((item) => String(item.categoryId)).toSorted(compareText)).toEqual(
      [seeded.invest, TRANSFER_CATEGORY_ID, TRANSFER_CATEGORY_ID].toSorted(compareText),
    );
    expect(await budget()).toHaveProperty('readyToAssign', before);

    await move(250);
    expect(await activity(seeded.invest)).toBe(-350);
    const [first] = await mainSides();
    expect(first).toMatchObject({ payee: 'Bills', amount: -250, categoryId: seeded.invest });
    expect(await pot()).toHaveProperty('balance', 350);
  });

  it('counts nothing once the money is back', async () => {
    const before = await spentOnInvesting();
    await move(250);
    await move(-350);
    expect(await activity(seeded.invest)).toBe(0);
    expect(await pot()).toHaveProperty('balance', 0);
    expect(await budget()).toHaveProperty('readyToAssign', before);

    await monzoApp.call('POST', '/rules', { name: 'Bills', query: 'payee = Bills', categoryId: seeded.other });
    await monzoApp.call('POST', '/rules/apply');
    expect(await activity(seeded.other)).toBe(0);
  });

  it('can go to another category, and back to transfers', async () => {
    await move(100);
    await spendOn(seeded.invest);
    await spendOn(seeded.invest);
    await spendOn(seeded.other);
    expect(await activity(seeded.invest)).toBe(0);
    expect(await activity(seeded.other)).toBe(-100);
    const { body } = await spendOn(null);
    expect(body).toMatchObject({ onBudget: true, pot: { spentOn: null } });
    expect(await activity(seeded.other)).toBe(0);
    const mainSidesResult = await mainSides();
    expect(mainSidesResult.map((item) => item.categoryId)).toEqual([TRANSFER_CATEGORY_ID]);
  });

  it('can’t be money coming in, or the pot for later months', async () => {
    expect(await spendOn(INCOME_CATEGORY_ID)).toHaveProperty('status', 400);
    await monzoApp.call('PATCH', '/pots/settings', { laterPotId: BILLS });
    expect(await spendOn(seeded.invest)).toMatchObject({ status: 400, body: { error: textMatching(/holds the money for later months/) } });
    expect(await spendOn(null)).toHaveProperty('status', 200);
  });

  it('keeps a move’s other side when you give it another category, and won’t split it', async () => {
    await move(100);
    await spendOn(seeded.invest);
    const [side] = (await mainSides()) as [Item];
    await monzoApp.call('PATCH', `/transactions/${side.id}`, { categoryId: seeded.other, transferAccountId: null });
    expect(await activity(seeded.other)).toBe(-100);
    expect(await pot()).toHaveProperty('balance', 100);
    const { id } = await pot();
    await monzoApp.call('PATCH', `/transactions/${side.id}`, { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: id });
    expect(await activity(seeded.invest)).toBe(-100);
    const parts = [
      { categoryId: seeded.invest, amount: -50 },
      { categoryId: seeded.other, amount: -50 },
    ];
    expect(await monzoApp.call.status('PUT', `/transactions/${side.id}/splits`, { splits: parts })).toBe(400);
    expect(await pot()).toHaveProperty('balance', 100);
  });

  it('counts a transfer typed in from the pot’s side too', async () => {
    await spendOn(seeded.invest);
    const { id } = await pot();
    await monzoApp.call('POST', '/transactions', {
      accountId: id,
      date: `${MONTH}-14`,
      amount: 40,
      payee: '',
      transferAccountId: seeded.monzo,
      categoryId: TRANSFER_CATEGORY_ID,
    });
    expect(await activity(seeded.invest)).toBe(-40);
  });

  it('counts the part of a split put in it, which stays a transfer to edit', async () => {
    await spendOn(seeded.invest);
    const { readyToAssign: before } = await budget();
    const { id, splits } = await splitWithPot();
    expect(await activity(seeded.invest)).toBe(-40);
    expect(await budget()).toHaveProperty('readyToAssign', before);

    const { splits: read } = await monzoApp.repository.transactions.getTransaction(id);
    expect(read).toMatchObject(splits);
    await monzoApp.call('PUT', `/transactions/${id}/splits`, { splits: read });
    expect(await activity(seeded.invest)).toBe(-40);
    expect(await pot()).toHaveProperty('balance', 40);
  });

  it('counts that part as what it counts as next, or as a transfer again', async () => {
    const { id, splits } = await splitWithPot();
    expect(await activity(seeded.invest)).toBe(0);
    await spendOn(seeded.invest);
    expect(await activity(seeded.invest)).toBe(-40);
    await spendOn(seeded.other);
    expect(await activity(seeded.invest)).toBe(0);
    expect(await activity(seeded.other)).toBe(-100);
    await spendOn(null);
    expect(await activity(seeded.other)).toBe(-60);
    expect(await monzoApp.repository.transactions.getTransaction(id)).toMatchObject({ splits });
  });

  it('keeps the rest of the split when what that part counts as is deleted', async () => {
    await spendOn(seeded.invest);
    const { id, splits } = await splitWithPot();
    await monzoApp.call('DELETE', `/categories/${seeded.invest}`);
    expect(await monzoApp.repository.transactions.getTransaction(id)).toMatchObject({ splits });
    expect(await activity(seeded.other)).toBe(-60);
  });

  it('follows its category when that’s deleted', async () => {
    await move(100);
    await spendOn(seeded.invest);
    await monzoApp.call('DELETE', `/categories/${seeded.invest}?moveTo=${seeded.other}`);
    expect(await pot()).toHaveProperty('pot.spentOn', seeded.other);
    expect(await activity(seeded.other)).toBe(-100);
    await monzoApp.call('DELETE', `/categories/${seeded.other}`);
    expect(await pot()).toMatchObject({ onBudget: true, pot: { spentOn: null } });
    const mainSidesResult = await mainSides();
    expect(mainSidesResult.map((item) => item.categoryId)).toEqual([TRANSFER_CATEGORY_ID]);
  });

  it('can’t hold the budget’s money as well', async () => {
    await monzoApp.call('PATCH', `/categories/${seeded.other}`, { potId: BILLS });
    await refused(await spendOn(seeded.invest), /^Bills holds the money budgeted for Other\./);
    await monzoApp.call('PATCH', `/categories/${seeded.other}`, { potId: null });
    await monzoApp.call('PATCH', '/pots/settings', { laterPotId: 'pot_mock_later' });
    await refused(await spendOn(seeded.invest, 'Later'), /later months/);

    expect(await spendOn(seeded.invest)).toHaveProperty('status', 200);
    const spent = /^Money put in Bills counts as spent/;
    await refused(await monzoApp.call('PATCH', `/categories/${seeded.other}`, { potId: BILLS }), spent);
    await refused(await monzoApp.call('PATCH', '/pots/settings', { laterPotId: BILLS }), spent);
    const { id } = await pot();
    await refused(await monzoApp.call('PATCH', `/accounts/${id}`, { onBudget: true }), /^Money put in this pot counts as spent/);
    await refused(
      await monzoApp.call('PUT', `/accounts/${seeded.monzo}/spent-on`, { categoryId: seeded.invest }),
      /^Only money put in a pot/,
    );
    expect(await monzoApp.call.status('PUT', '/accounts/nope/spent-on', { categoryId: null })).toBe(404);
    await expect(monzoApp.repository.pots.setPotSpending('nope', null)).rejects.toThrow();
  });

  it('is repaid from its category’s pot as soon as the bank says money went in', async () => {
    await spendOn(seeded.invest);
    await monzoApp.call('PATCH', `/categories/${seeded.invest}`, { potId: 'pot_mock_holiday' });
    await monzoApp.call('PUT', `/budget/${MONTH}/categories/${seeded.invest}`, { amount: 10_000 });
    await monzoApp.call('PATCH', '/pots/settings', { enabled: true, keepInAccount: 0 });
    await monzoApp.call('POST', '/pots/sync');
    const sent = await monzoApp.app.request(`/api/webhooks/monzo/${buildWebhookSecret('auth-secret', OWNER_ID)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        type: 'transaction.created',
        data: {
          account_id: 'acc_mock_monzo',
          id: 'tx_round_up',
          amount: -16,
          created: '2026-12-14T10:00:00Z',
          settled: '2026-12-14T10:00:00Z',
          description: BILLS,
          scheme: 'uk_retail_pot',
          metadata: { pot_id: BILLS },
        },
      }),
    });
    expect(sent.status).toBe(200);
    const { pots: updatedPots } = await monzoApp.call.body('GET', '/pots');
    const pots = updatedPots as { name: string; balance: number }[];
    expect(pots.find(({ name }) => name === 'Holiday')?.balance).toBe(9984);
  });
});

it('keeps both sides of a move typed in by hand the same once unlinked, whichever is changed', async () => {
  await spendOn(seeded.invest);
  const { id: potAccount } = await pot();
  const typed = await monzoApp.call.body('POST', '/transactions', {
    accountId: seeded.monzo,
    date: '2026-12-10',
    amount: -3000,
    payee: 'Top up',
  });
  await monzoApp.call('PATCH', `/transactions/${typed.id}`, { transferAccountId: potAccount });
  const ledgerResult = await ledger(potAccount);
  const [side] = ledgerResult.filter((item) => item.amount === 3000) as [Item];
  await monzoApp.call('POST', `/accounts/${seeded.monzo}/unlink`);
  await monzoApp.call('PATCH', `/transactions/${side.id}`, { amount: 4500, date: '2026-12-11' });
  const updatedLedgerResult = await ledger(seeded.monzo);
  expect(updatedLedgerResult.find((item) => item.id === typed.id)).toMatchObject({
    amount: -4500,
    date: '2026-12-11',
    categoryId: seeded.invest,
  });
});
