import { TRANSFER_CATEGORY_ID } from '@budget/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { webhookSecret } from '../src/auth.ts';
import { createTestApp } from './helpers.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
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

let m: TestApp;
let monzo: string;
let invest: string;
let other: string;
let moves = 0;

/** Links the mock Monzo account, approving access on the second try as the app asks. */
async function link(): Promise<string> {
  const started = await m.call('POST', '/bank/links', { redirectOrigin: 'http://localhost:5173' });
  const url = new URL(started.body.link);
  const callback = new URL((await m.monzoMock.request(`${url.pathname}${url.search}`)).headers.get('location') as string);
  const path = `/bank/links/${String(callback.searchParams.get('state'))}/complete`;
  const code = callback.searchParams.get('code');
  await m.call('POST', path, { code });
  return (await m.call('POST', path, { code })).body.accountIds[0];
}

const pot = async (name = 'Bills') =>
  ((await m.call('GET', '/accounts')).body as Pot[]).find((account) => account.pot && account.name === name) as Pot;
const ledger = async (accountId: string) => (await m.call('GET', `/transactions?accountId=${accountId}`)).body.items as Item[];
/** The account's side of its moves in and out of the pot, newest first. */
const mainSides = async () => {
  const { id } = await pot();
  return (await ledger(monzo)).filter((item) => item.transferAccountId === id);
};
/** Moves money in or out of the pot at the bank, and syncs. */
async function move(amount: number) {
  await m.bank.movePot(monzo, BILLS, amount, `move-${String(moves++)}`);
  await m.call('POST', `/accounts/${monzo}/sync`);
}
const spendOn = async (categoryId: string | null, name = 'Bills') =>
  m.call('PUT', `/accounts/${(await pot(name)).id}/spent-on`, { categoryId });
const budget = async () => (await m.call('GET', `/budget/${MONTH}`)).body;
const activity = async (id: string): Promise<number> =>
  (await budget()).groups
    .flatMap((group: { categories: { id: string; activity: number }[] }) => group.categories)
    .find((category: { id: string }) => category.id === id).activity;

beforeEach(async () => {
  m = await createTestApp({ cronSecret: 'cron-secret' });
  monzo = await link();
  const group = (await m.call('POST', '/groups', { name: 'Savings' })).body;
  invest = (await m.call('POST', '/categories', { groupId: group.id, name: 'Investments' })).body.id;
  other = (await m.call('POST', '/categories', { groupId: group.id, name: 'Other' })).body.id;
});

afterEach(async () => {
  await m.close();
});

describe('a pot whose money counts as spent', () => {
  it('counts what’s in it already, then what goes in and comes out, and leaves the budget', async () => {
    // Filled and emptied before, which cancels out, then filled again.
    await move(300);
    await move(-300);
    await move(100);
    const before = (await budget()).readyToAssign;
    expect((await spendOn(invest)).body).toMatchObject({ onBudget: false, balance: 100, pot: { potId: BILLS, spentOn: invest } });
    expect(await activity(invest)).toBe(-100);
    expect((await mainSides()).map((item) => item.categoryId).sort()).toEqual([invest, TRANSFER_CATEGORY_ID, TRANSFER_CATEGORY_ID].sort());
    expect((await budget()).readyToAssign).toBe(before);

    await move(250);
    expect(await activity(invest)).toBe(-350);
    expect((await mainSides())[0]).toMatchObject({ payee: 'Bills', amount: -250, categoryId: invest });
    expect((await pot()).balance).toBe(350);
    // Emptied into the account, to be paid from there.
    await move(-350);
    expect(await activity(invest)).toBe(0);
    expect((await pot()).balance).toBe(0);
    expect((await budget()).readyToAssign).toBe(before);

    // Rules leave its moves alone.
    await m.call('POST', '/rules', { name: 'Bills', query: 'payee = Bills', categoryId: other });
    await m.call('POST', '/rules/apply');
    expect(await activity(other)).toBe(0);
  });

  it('can go to another category, and back to transfers', async () => {
    await move(100);
    await spendOn(invest);
    await spendOn(invest);
    await spendOn(other);
    expect(await activity(invest)).toBe(0);
    expect(await activity(other)).toBe(-100);
    expect((await spendOn(null)).body).toMatchObject({ onBudget: true, pot: { spentOn: null } });
    expect(await activity(other)).toBe(0);
    expect((await mainSides()).map((item) => item.categoryId)).toEqual([TRANSFER_CATEGORY_ID]);
  });

  it('keeps a move’s other side when you give it another category, and won’t split it', async () => {
    await move(100);
    await spendOn(invest);
    const [side] = (await mainSides()) as [Item];
    await m.call('PATCH', `/transactions/${side.id}`, { categoryId: other, transferAccountId: null });
    expect(await activity(other)).toBe(-100);
    expect((await pot()).balance).toBe(100);
    // Made a transfer to the pot again, it's spent as the pot says.
    await m.call('PATCH', `/transactions/${side.id}`, { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: (await pot()).id });
    expect(await activity(invest)).toBe(-100);
    const parts = [
      { categoryId: invest, amount: -50 },
      { categoryId: other, amount: -50 },
    ];
    expect((await m.call('PUT', `/transactions/${side.id}/splits`, { splits: parts })).status).toBe(400);
    expect((await pot()).balance).toBe(100);
  });

  it('counts a transfer typed in from the pot’s side too', async () => {
    await spendOn(invest);
    await m.call('POST', '/transactions', {
      accountId: (await pot()).id,
      date: `${MONTH}-14`,
      amount: 40,
      payee: '',
      transferAccountId: monzo,
      categoryId: TRANSFER_CATEGORY_ID,
    });
    expect(await activity(invest)).toBe(-40);
  });

  it('follows its category when that’s deleted', async () => {
    await move(100);
    await spendOn(invest);
    await m.call('DELETE', `/categories/${invest}?moveTo=${other}`);
    expect((await pot()).pot.spentOn).toBe(other);
    expect(await activity(other)).toBe(-100);
    await m.call('DELETE', `/categories/${other}`);
    expect(await pot()).toMatchObject({ onBudget: true, pot: { spentOn: null } });
    expect((await mainSides()).map((item) => item.categoryId)).toEqual([TRANSFER_CATEGORY_ID]);
  });

  it('can’t hold the budget’s money as well', async () => {
    const refused = async (response: { status: number; body: unknown }, message: RegExp) => {
      expect(response).toMatchObject({ status: 400, body: { error: expect.stringMatching(message) } });
    };
    await m.call('PATCH', `/categories/${other}`, { potId: BILLS });
    await refused(await spendOn(invest), /^Bills holds the money budgeted for Other\./);
    await m.call('PATCH', `/categories/${other}`, { potId: null });
    await m.call('PATCH', '/pots/settings', { laterPotId: 'pot_mock_later' });
    await refused(await spendOn(invest, 'Later'), /later months/);

    expect((await spendOn(invest)).status).toBe(200);
    const spent = /^Money put in Bills counts as spent/;
    await refused(await m.call('PATCH', `/categories/${other}`, { potId: BILLS }), spent);
    await refused(await m.call('PATCH', '/pots/settings', { laterPotId: BILLS }), spent);
    await refused(await m.call('PATCH', `/accounts/${(await pot()).id}`, { onBudget: true }), /^Money put in this pot counts as spent/);
    await refused(await m.call('PUT', `/accounts/${monzo}/spent-on`, { categoryId: invest }), /^Only money put in a pot/);
    expect((await m.call('PUT', '/accounts/nope/spent-on', { categoryId: null })).status).toBe(404);
    await expect(m.repository.pots.setPotSpending('nope', null)).rejects.toThrow();
  });

  it('is repaid from its category’s pot as soon as the bank says money went in', async () => {
    await spendOn(invest);
    await m.call('PATCH', `/categories/${invest}`, { potId: 'pot_mock_holiday' });
    await m.call('PUT', `/budget/${MONTH}/categories/${invest}`, { amount: 10000 });
    await m.call('PATCH', '/pots/settings', { enabled: true, keepInAccount: 0 });
    await m.call('POST', '/pots/sync');
    const sent = await m.app.request(`/api/webhooks/monzo/${webhookSecret('auth-secret')}`, {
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
    const pots = (await m.call('GET', '/pots')).body.pots as { name: string; balance: number }[];
    expect(pots.find(({ name }) => name === 'Holiday')?.balance).toBe(9984);
  });
});

it('keeps both sides of a move typed in by hand the same, whichever is changed', async () => {
  await spendOn(invest);
  const { id: potAccount } = await pot();
  const typed = (await m.call('POST', '/transactions', { accountId: monzo, date: '2026-12-10', amount: -3000, payee: 'Top up' })).body;
  await m.call('PATCH', `/transactions/${String(typed.id)}`, { transferAccountId: potAccount });
  const [side] = (await ledger(potAccount)).filter((item) => item.amount === 3000) as [Item];
  await m.call('PATCH', `/transactions/${side.id}`, { amount: 4500, date: '2026-12-11' });
  expect((await ledger(monzo)).find((item) => item.id === typed.id)).toMatchObject({
    amount: -4500,
    date: '2026-12-11',
    categoryId: invest,
  });
});
