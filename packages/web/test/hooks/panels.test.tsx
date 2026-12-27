import { act, renderHook, waitFor } from '@testing-library/react';
import { currentMonth } from '@budget/core';
import { describe, expect, it, vi } from 'vitest';
import { useAccessTokens } from '#src/components/features/settings/AccessTokens/useAccessTokens.ts';
import { useActivity } from '#src/components/features/reports/ActivityPanel/Activity/useActivity.ts';
import { useBudgetBalance } from '#src/components/domain/forecast/BudgetBalance/useBudgetBalance.ts';
import { useChangePayment } from '#src/components/domain/payments/ChangePayment/useChangePayment.ts';
import { useAccountLinks } from '#src/components/features/frame/Layout/AccountLinks/useAccountLinks.ts';
import { useLayout } from '#src/components/features/frame/Layout/useLayout.ts';
import { useMonzoClientForm } from '#src/components/domain/monzo/MonzoClientForm/useMonzoClientForm.ts';
import { ROWS_AT_ONCE, useDrawnRows } from '#src/components/core/MoreRows/useDrawnRows.ts';
import { useOverduePayment } from '#src/components/domain/payments/OverduePayment/useOverduePayment.ts';
import { usePushSwitch } from '#src/components/features/settings/PushSwitch/usePushSwitch.ts';
import { useSideLink } from '#src/components/core/SideLink/useSideLink.ts';
import {
  usePageLocation,
  usePanelState,
  useRoutePanel,
} from '#src/components/core/SlideIn/usePanelRoute.ts';
import { useHasBeenOpen } from '#src/components/core/SlideIn/useHasBeenOpen.ts';
import { useSlideIn } from '#src/components/core/SlideIn/useSlideIn.ts';
import { account, onPhone, page, transaction } from '#test/support/harness.tsx';
import { runHook, submitted } from '#test/support/run-hook.tsx';

describe('useAccessTokens', () => {
  const tokens = [{ id: 'k1', name: 'Laptop' }];
  const made = { id: 'k2', name: 'Phone', token: 'shown once' };
  const routes = {
    'GET /api/access-tokens': tokens,
    'POST /api/access-tokens': made,
    'DELETE /api/access-tokens/k1': { ok: true },
  };

  it('makes a token, shows it once and clears the form', async () => {
    const hook = runHook(useAccessTokens, { routes });
    await hook.act(({ setName, setCanChange }) => {
      setName(' Phone ');
      setCanChange(true);
    });
    await hook.act(({ create }) => create.mutateAsync());
    expect(hook.api.bodies('POST', '/api/access-tokens')).toEqual([
      { name: 'Phone', canChange: true },
    ]);
    expect(hook.current()).toMatchObject({ made: 'shown once', name: '', canChange: false });
  });

  it('revokes one', async () => {
    const hook = runHook(useAccessTokens, { routes });
    await hook.act(({ revoke }) => revoke.mutateAsync({ id: 'k1', name: 'Laptop' } as never));
    expect(hook.api.sent('GET', '/api/access-tokens').length).toBeGreaterThan(1);
  });
});

describe('useActivity', () => {
  it('groups transactions by category, leaving out empty ones', async () => {
    const items = [transaction({ id: 't1', categoryId: 'rent' }), transaction({ id: 't2' })];
    const categories = [
      { id: 'rent', name: 'Rent' },
      { id: 'fun', name: 'Fun' },
      { id: null, name: 'Uncategorised' },
    ];
    const hook = runHook(
      () =>
        useActivity({
          kind: 'spending',
          from: '2026-12-01',
          to: '2026-12-31',
          title: 'All',
          categories,
        } as never),
      {
        routes: { 'GET /api/reports/spending/activity': items },
      },
    );
    expect(hook.current().sections).toEqual([]);
    await waitFor(() => {
      expect(hook.current().sections.map(({ name }) => name)).toEqual(['Rent', 'Uncategorised']);
    });
    expect(hook.current().shown.size).toBe(2);
  });
});

describe('useBudgetBalance', () => {
  it('lists what’s short only once asked', () => {
    const { result } = renderHook(() => useBudgetBalance({ funding: { gaps: [] } } as never));
    expect(result.current).toMatchObject({ isListed: false, short: [] });
    act(() => {
      result.current.toggleList();
    });
    expect(result.current.isListed).toBe(true);
  });
});

describe.each([
  { name: 'useChangePayment', useIt: useChangePayment },
  { name: 'useOverduePayment', useIt: useOverduePayment },
])('$name', ({ useIt }) => {
  it('opens and closes', () => {
    const { result } = renderHook(useIt);
    expect(result.current.open).toBe(false);
    act(() => {
      result.current.setOpen(true);
    });
    expect(result.current.open).toBe(true);
  });
});

describe('useAccountLinks', () => {
  it('leaves out closed, hidden and pot accounts, and fetches one ahead of a click', async () => {
    const accounts = [
      account(),
      account({ id: 'a2', closed: true }),
      account({ id: 'a3', hidden: true }),
      account({ id: 'a4', pot: { potId: 'p1' } }),
    ];
    const hook = runHook(useAccountLinks, {
      routes: { 'GET /api/accounts': accounts, 'GET /api/transactions': page([]) },
    });
    await waitFor(() => {
      expect(hook.current().shown.map(({ id }) => id)).toEqual(['acc-1']);
      expect(hook.current().hidden.map(({ id }) => id)).toEqual(['a3']);
    });
    await hook.act(({ warm }) => {
      warm('acc-1');
    });
    expect(hook.api.sent('GET', '/api/transactions')[0]?.query.get('accountId')).toBe('acc-1');
  });
});

describe('useLayout', () => {
  it('knows the page, and the account the transactions are of', async () => {
    const hook = runHook(useLayout, { path: '/transactions?accountId=a1' });
    expect(hook.current()).toMatchObject({
      page: { to: '/transactions' },
      shownAccount: 'a1',
      opened: false,
    });
    await hook.act(({ setOpened }) => {
      setOpened(true);
    });
    expect(hook.current().opened).toBe(true);
    await hook.act(({ close }) => {
      close();
    });
    expect(hook.current().opened).toBe(false);
    expect(runHook(useLayout, { path: '/?accountId=a1' }).current()).toMatchObject({
      page: { to: '/' },
      shownAccount: null,
    });
  });

  it('fetches a page’s data ahead of a click', async () => {
    const hook = runHook(useLayout, { path: '/nowhere' });
    await waitFor(() => {
      expect(hook.api.requests.length).toBeGreaterThan(0);
    });
    hook.queryClient.clear();
    hook.api.requests.length = 0;
    await hook.act(({ warm }) => {
      warm('/budget')();
    });
    expect(hook.api.requests.map(({ path }) => path)).toContain(`/api/budget/${currentMonth()}`);
  });
});

describe('useMonzoClientForm', () => {
  it('saves the client, clears the form and says it’s ready', async () => {
    const hook = runHook(useMonzoClientForm, {
      routes: { 'PUT /api/me/monzo-client': { ok: true } },
    });
    await hook.act(({ setClientId, setClientSecret }) => {
      setClientId('the id');
      setClientSecret('the secret');
    });
    await hook.act(({ submit }) => {
      submit(submitted());
    });
    await waitFor(() => {
      expect(hook.current()).toMatchObject({ clientId: '', clientSecret: '' });
    });
    expect(hook.api.bodies('PUT', '/api/me/monzo-client')).toEqual([
      { clientId: 'the id', clientSecret: 'the secret' },
    ]);
    expect(document.body).toHaveTextContent('Monzo is ready to link');
  });
});

describe('useDrawnRows', () => {
  it('draws more on request, and starts again for a new list', () => {
    const { result, rerender } = renderHook((list: string) => useDrawnRows(list), {
      initialProps: 'one',
    });
    act(() => {
      result.current.showMore();
    });
    expect(result.current.drawn).toBe(2 * ROWS_AT_ONCE);
    rerender('two');
    expect(result.current.drawn).toBe(ROWS_AT_ONCE);
  });
});

describe('usePushSwitch', () => {
  it('has nothing to switch where push isn’t supported', () => {
    expect(runHook(usePushSwitch).current()).toMatchObject({
      isSupported: false,
      subscribed: undefined,
      busy: false,
    });
  });
});

describe('useSideLink', () => {
  it('gives the theme’s colours', () => {
    expect(renderHook(useSideLink).result.current.token).toHaveProperty('colorPrimary');
  });
});

describe('usePageLocation', () => {
  it('is the page itself, or home under a panel opened on its own', () => {
    expect(runHook(usePageLocation, { path: '/budget' }).current()).toMatchObject({
      pathname: '/budget',
    });
    expect(runHook(usePageLocation, { path: '/cover/rent' }).current()).toMatchObject({
      pathname: '/',
    });
  });
});

describe('usePanelState', () => {
  it('keeps the page a panel is opened over', () => {
    expect(runHook(usePanelState, { path: '/budget?month=2026-11#rent' }).current()).toEqual({
      under: { pathname: '/budget', search: '?month=2026-11', hash: '#rent' },
    });
  });
});

describe('useRoutePanel', () => {
  it('slides shut first, then goes home when nothing is under it', async () => {
    const hook = runHook(useRoutePanel, { path: '/cover/rent' });
    await hook.act(({ onClose }) => {
      onClose();
    });
    expect(hook.current().open).toBe(false);
    expect(hook.address()).toBe('/cover/rent');
    await hook.act(({ onClosed }) => {
      onClosed();
    });
    expect(hook.address()).toBe('/');
  });
});

describe('useSlideIn', () => {
  it('knows whether it has settled, and whether the screen is narrow', () => {
    const { result } = renderHook(useSlideIn);
    expect(result.current.settled).toBe(false);
    act(() => {
      result.current.onOpenChanged(true);
    });
    expect(result.current.settled).toBe(true);
    onPhone();
    expect(renderHook(useSlideIn).result.current.isNarrow).toBe(true);
    vi.unstubAllGlobals();
  });
});

describe('useHasBeenOpen', () => {
  it('knows whether it has ever been open', () => {
    const { result, rerender } = renderHook(useHasBeenOpen, { initialProps: false });
    expect(result.current).toBe(false);
    rerender(true);
    expect(result.current).toBe(true);
    rerender(false);
    expect(result.current).toBe(true);
  });
});
