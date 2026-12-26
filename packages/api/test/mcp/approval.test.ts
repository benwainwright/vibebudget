import type { CategoryGroup } from '@budget/core';
import type { ElicitResult, InputRequiredResult } from '@modelcontextprotocol/client';
import { describe, expect, it } from 'vitest';
import { TIME_TO_ANSWER_MS } from '#src/mcp/approval.ts';
import { captureLog } from '#test/support/captured-log.ts';
import { linkMonzo } from '#test/support/link-monzo.ts';
import { textContaining } from '#test/support/matchers.ts';
import { connectMcp, type Reply } from '#test/support/mcp-client.ts';
import { NOW } from '#test/support/now.ts';
import { monzoApp, potBalances, setUpBudget } from '#test/support/pots-fixtures.ts';

const YES: ElicitResult = { action: 'accept', content: { yes: true } };

async function linkedBudget({ enabled = true } = {}) {
  await linkMonzo(monzoApp);
  const budget = await setUpBudget();
  await monzoApp.call('PATCH', '/pots/settings', { enabled, keepInAccount: 0 });
  const { token } = await monzoApp.call.body('POST', '/access-tokens', { name: 'Claude', canChange: true });
  return { ...budget, token };
}

function asking(answer: ElicitResult) {
  const asked: string[] = [];
  const reply: Reply = (message) => {
    asked.push(message);
    return answer;
  };
  return { asked, reply };
}

async function assignedToRent(id: string) {
  const { groups } = await monzoApp.call.body('GET', '/budget/2026-12');
  return groups.flatMap(({ categories }) => categories).find((category) => category.id === id)?.assigned;
}

describe('approving MCP changes that can move real money', () => {
  it('asks the person first, in words, and moves nothing unless they say yes', async () => {
    const { token, rent } = await linkedBudget();
    const before = await potBalances();
    const no = asking({ action: 'decline' });
    const refused = await connectMcp({ app: monzoApp.app, token, reply: no.reply });
    expect(await refused.use('move_pots_to_match_budget')).toEqual({
      isError: false,
      text: 'The person didn’t approve this, so nothing was changed.',
    });
    expect(no.asked).toEqual([textContaining('Move money between pots to match the budget? Due now: £')]);
    expect(no.asked[0]).toContain('This can move real money between your Monzo pots straight away.');
    expect(await potBalances()).toEqual(before);

    const yes = asking(YES);
    const approved = await connectMcp({ app: monzoApp.app, token, reply: yes.reply });
    expect(await approved.read('move_pots_to_match_budget')).toMatchObject({ live: true });
    expect(await potBalances()).not.toEqual(before);
    await approved.use('move_pots_to_match_budget');
    expect(yes.asked.at(-1)).toContain('Due now: nothing.');
    await monzoApp.call('PUT', `/budget/2026-12/categories/${rent.id}`, { amount: 40_000 });
    await approved.use('move_pots_to_match_budget');
    expect(yes.asked.at(-1)).toMatch(/Due now: £[\d.,]+ out of Bills/);
  });

  it('says so when what’s due can’t be read', async () => {
    const { token } = await linkedBudget();
    await monzoApp.monzoMock.request('/mock/expire', { method: 'POST' });
    captureLog('error');
    const { asked, reply } = asking({ action: 'decline' });
    const { use } = await connectMcp({ app: monzoApp.app, token, reply });
    await use('move_pots_to_match_budget');
    expect(asked).toEqual([textContaining('What’s due now couldn’t be worked out.')]);
  });

  it('takes an unticked box as no', async () => {
    const { token, rent } = await linkedBudget();
    const { reply } = asking({ action: 'accept', content: { yes: false } });
    const { use } = await connectMcp({ app: monzoApp.app, token, reply });
    await use('assign_to_category', { month: '2026-12', id: rent.id, amount: 1 });
    expect(await assignedToRent(rent.id)).toBe(50_000);
  });

  it('asks about budget changes too while pots follow the budget, naming what they touch', async () => {
    const { token, rent, holiday } = await linkedBudget();
    const { asked, reply } = asking(YES);
    const { read, use } = await connectMcp({ app: monzoApp.app, token, reply });
    await read('assign_to_category', { month: '2026-12', id: rent.id, amount: 60_000 });
    expect(asked).toEqual([
      'Set what a category is assigned? month: 2026-12; which: Rent; amount: £600.00 Your Monzo pots follow the budget, so this can move real money between them when they next sync.',
    ]);
    expect(await assignedToRent(rent.id)).toBe(60_000);
    const { items } = await monzoApp.call.body('GET', '/transactions?limit=12');
    const ids = [...items.map(({ id }) => id), ...Array.from({ length: 12 - items.length }, (_unused, index) => `gone-${String(index)}`)];
    await read('update_many_transactions', { ids, categoryId: null, payee: 'x'.repeat(200) });
    expect(asked.at(-1)).toMatch(
      /^Change many transactions at once\? ids: .+ £[\d.,]+ on 2026-\d\d-\d\d, .+, 2 more; category: none; payee: x+ /,
    );
    await read('set_category_target', { month: '2026-12', id: holiday.id, amount: null, repeat: true });
    expect(asked.at(-1)).toContain('amount: none; repeat: true');
    await use('delete_transaction', { id: 'missing' });
    expect(asked.at(-1)).toContain('Delete a transaction? which: missing');
    await use('split_transaction', { id: ids[0], splits: [] });
    expect(asked.at(-1)).toContain('splits: nothing');
    await use('split_transaction', { id: ids[0], splits: [{ categoryId: rent.id, amount: -100 }] });
    expect(asked.at(-1)).toContain('splits: (category: Rent, amount: -£1.00)');
  });

  it('never asks to read, or to change what can’t move money', async () => {
    const { token } = await linkedBudget();
    const { asked, reply } = asking({ action: 'decline' });
    const { read } = await connectMcp({ app: monzoApp.app, token, reply });
    await read('get_pots_status');
    await read('preview_query', { query: 'amount > 1' });
    await read('mark_payees_different', { payees: ['A', 'B'] });
    expect(asked).toEqual([]);
  });

  it('only asks about pot settings while pots don’t follow the budget', async () => {
    const { token } = await linkedBudget({ enabled: false });
    const { asked, reply } = asking({ action: 'cancel' });
    const { read, use } = await connectMcp({ app: monzoApp.app, token, reply });
    await read<CategoryGroup>('create_category_group', { name: 'Extras' });
    expect(asked).toEqual([]);
    await use('update_pot_settings', { enabled: true, potMinimums: { pot_mock_bills: 500 } });
    expect(asked).toEqual([textContaining('(Bills: £5.00)')]);
    expect(await monzoApp.call.body('GET', '/pots')).toHaveProperty('settings.enabled', false);
  });

  it('changes nothing where the person can’t be asked', async () => {
    const { token, rent } = await linkedBudget();
    const { use } = await connectMcp({ app: monzoApp.app, token });
    expect(await use('assign_to_category', { month: '2026-12', id: rent.id, amount: 1 })).toEqual({
      isError: true,
      text: textContaining('They can do it at http://localhost.'),
    });
    const old = await connectMcp({ app: monzoApp.app, token, options: { versionNegotiation: { mode: 'legacy' } } });
    expect(await old.use('run_auto_budget')).toHaveProperty('isError', true);
    expect(await assignedToRent(rent.id)).toBe(50_000);
  });

  it('holds a yes to the very call it was given for, for a few minutes', async () => {
    const { token, rent } = await linkedBudget();
    const { reply } = asking(YES);
    const { client } = await connectMcp({ app: monzoApp.app, token, reply, options: { inputRequired: { autoFulfill: false } } });
    const change = (amount: number, requestState?: string) =>
      client.request(
        {
          method: 'tools/call',
          params: {
            name: 'assign_to_category',
            arguments: { month: '2026-12', id: rent.id, amount },
            ...(requestState !== undefined && { requestState, inputResponses: { approval: YES } }),
          },
        },
        { allowInputRequired: true },
      ) as Promise<Partial<InputRequiredResult>>;
    const { requestState } = await change(100);
    expect(await change(99_999, requestState)).toHaveProperty('resultType', 'input_required');
    expect(await change(100, 'made up')).toHaveProperty('resultType', 'input_required');
    monzoApp.setNow(new Date(NOW.getTime() + TIME_TO_ANSWER_MS + 1));
    expect(await change(100, requestState)).toHaveProperty('resultType', 'input_required');
    expect(await assignedToRent(rent.id)).toBe(50_000);
    monzoApp.setNow(NOW);
    expect(await change(100, requestState)).not.toHaveProperty('resultType', 'input_required');
    expect(await assignedToRent(rent.id)).toBe(100);
  });
});
