import { expect, it } from 'vitest';
import { linkMonzo } from '#test/support/link-monzo.ts';
import { connectMcp } from '#test/support/mcp-client.ts';
import { monzoApp, potBalances, setUpBudget } from '#test/support/pots-fixtures.ts';

it('switches pots on and moves them to match the budget, without asking', async () => {
  await linkMonzo(monzoApp);
  await setUpBudget();
  const { token } = await monzoApp.call.body('POST', '/access-tokens', {
    name: 'Claude',
    canChange: true,
  });
  const { read } = await connectMcp({ app: monzoApp.app, token });
  const before = await potBalances();
  await read('update_pot_settings', { enabled: true, keepInAccount: 0 });
  expect(await potBalances()).toEqual(before);
  expect(await read('move_pots_to_match_budget')).toMatchObject({ live: true });
  expect(await potBalances()).not.toEqual(before);
});
