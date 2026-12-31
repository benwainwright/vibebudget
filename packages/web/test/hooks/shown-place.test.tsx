import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';
import { useShownPlace } from '#src/components/features/frame/Layout/useShownPlace.ts';
import { account } from '#test/support/harness.tsx';
import { runHook } from '#test/support/run-hook.tsx';

const routes = {
  'GET /api/accounts': [account(), account({ id: 'a2', name: 'Bills', pot: { accountId: 'acc-1', potId: 'p1', spentOn: null } })],
};
const [list, pot] = ['/transactions', '/pots/acc-1/p1'] as const;

describe('useShownPlace', () => {
  it.each([
    { at: '/transactions?accountId=acc-1', path: list, shownAccount: 'acc-1' },
    { at: '/transactions?accountId=acc-1&q=payee = Cafe', path: list, shownAccount: 'acc-1' },
    { at: '/transactions?accountId=acc-1&q=account = all', path: list, shownAccount: null },
    { at: '/transactions?accountId=acc-1&q=account = Bills', path: pot, shownAccount: 'a2' },
    { at: pot, path: pot, shownAccount: 'a2' },
    { at: `${pot}?q=account = Current`, path: list, shownAccount: 'acc-1' },
    { at: `${pot}?q=account = all`, path: list, shownAccount: null },
    { at: '/budget?q=account = Bills', path: '/budget', shownAccount: null },
  ])('shows $path at $at', async ({ at, path, shownAccount }) => {
    const hook = runHook(useShownPlace, { path: at, routes });
    await waitFor(() => {
      expect(hook.current()).toMatchObject({ path, shownAccount });
    });
  });
});
