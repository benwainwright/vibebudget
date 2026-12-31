import { act, screen, waitFor } from '@testing-library/react';
import { getCurrentMonth, DASHBOARD_SECTIONS, requirePresent, getValue } from '@budget/core';
import { useImperativeHandle } from 'react';
import { afterEach, describe, expect, it, vi } from 'bun:test';
import { isAwaited } from '#src/lib/is-awaited.ts';
import { CARD_QUERIES } from '#src/pages/DashboardPage/DashboardSections/HomeCard/card-queries.ts';
import { keepHeight, computeKeptHeight } from '#src/pages/DashboardPage/DashboardSections/HomeCard/kept-heights.ts';
import { useHomeCard } from '#src/pages/DashboardPage/DashboardSections/HomeCard/useHomeCard.ts';
import { useAccountTitle } from '#src/pages/TransactionsPage/TransactionsHeader/useAccountTitle.ts';
import { useShownAccount } from '#src/pages/TransactionsPage/useShownAccount.ts';
import { keepLayout, findLastLayout } from '#src/queries/last-layout.ts';
import { queries } from '#src/queries/queries.ts';
import { FakeObserver, watchers } from '#test/support/fake-observer.ts';
import { account, emptyBudget, mockApi, onPhone, renderApp } from '#test/support/harness.tsx';
import { runHook } from '#test/support/run-hook.tsx';

afterEach(() => {
  vi.unstubAllGlobals();
  watchers.length = 0;
});

describe('isAwaited', () => {
  it.each([
    { isPending: true, errorUpdateCount: 0, expected: true },
    { isPending: true, errorUpdateCount: 1, expected: false },
    { isPending: false, errorUpdateCount: 0, expected: false },
  ])('waits for a first answer, but not again once it has failed: $isPending, $errorUpdateCount', ({ expected, ...query }) => {
    expect(isAwaited(query)).toBe(expected);
  });
});

const useCardOf = (element: HTMLDivElement) => {
  const { card, height } = useHomeCard('overspent');
  useImperativeHandle(card, () => element);
  return { height };
};

describe('useHomeCard', () => {
  it('keeps the card’s last height while what it shows loads, then follows its real one', async () => {
    vi.stubGlobal('ResizeObserver', FakeObserver);
    keepHeight({ columns: 'two', id: 'overspent' }, 240);
    const element = document.createElement('div');
    const height = vi.spyOn(element, 'offsetHeight', 'get').mockReturnValue(310);
    const hook = runHook(() => useCardOf(element));
    expect(hook.current().height).toBe(240);
    expect(watchers.flatMap(({ watched }) => watched)).not.toContain(element);
    act(() => {
      hook.queryClient.setQueryData(queries.budget(getCurrentMonth()).queryKey, emptyBudget(getCurrentMonth()));
    });
    await waitFor(() => {
      expect(hook.current().height).toBe(0);
    });
    const watcher = watchers.find(({ watched }) => watched.includes(element));
    watcher?.report([]);
    expect(computeKeptHeight({ columns: 'two', id: 'overspent' })).toBe(310);
    height.mockReturnValue(0);
    watcher?.report([]);
    expect(computeKeptHeight({ columns: 'two', id: 'overspent' })).toBe(0);
    hook.unmount();
    expect(watcher?.isStopped).toBe(true);
  });

  it('remembers one column’s heights apart from two', () => {
    keepHeight({ columns: 'two', id: 'overspent' }, 240);
    onPhone();
    expect(runHook(() => useHomeCard('overspent')).current().height).toBe(0);
  });

  it('knows what every card waits for', () => {
    expect(DASHBOARD_SECTIONS.filter((id) => getValue(CARD_QUERIES, id)().length === 0)).toEqual([]);
  });
});

describe('the home page', () => {
  it('holds a card’s place with an empty box until it knows if there’s anything to show', async () => {
    keepHeight({ columns: 'two', id: 'overspent' }, 240);
    const answer = Promise.withResolvers<ReturnType<typeof emptyBudget>>();
    mockApi({ [`GET /api/budget/${getCurrentMonth()}`]: () => answer.promise });
    const { container } = renderApp('/');
    await screen.findByRole('heading', { name: 'Home' });
    const card = requirePresent(container.querySelector('[data-section="overspent"]'));
    expect(card).toHaveStyle({ height: '240px' });
    answer.resolve(emptyBudget(getCurrentMonth()));
    await waitFor(() => {
      expect(card).not.toHaveStyle({ height: '240px' });
    });
    expect(card).toBeEmptyDOMElement();
  });
});

describe('the last home page layout', () => {
  const layout = { order: [...DASHBOARD_SECTIONS], hidden: [], categories: [] };

  it('is kept for the next visit', () => {
    expect(findLastLayout()).toBeUndefined();
    expect(keepLayout(layout)).toBe(layout);
    expect(findLastLayout()).toEqual(layout);
  });

  it('is left alone when it no longer fits', () => {
    localStorage.setItem('budget.last.home-layout', '{"order":"gone"}');
    expect(findLastLayout()).toBeUndefined();
  });
});

const useTitle = () => useAccountTitle(useShownAccount(undefined));
const titleAt = (path: string) => runHook(useTitle, { path, routes: accounts });
const accounts = { 'GET /api/accounts': [account({ name: 'Current' }), account({ id: 'a2', name: 'Joint' })] };

describe('useAccountTitle', () => {
  it.each([
    { path: '/transactions?accountId=a2', title: 'Joint' },
    { path: '/transactions', title: 'Current' },
  ])('shows the name it had last time at $path while accounts load', async ({ path, title }) => {
    const hook = titleAt(path);
    expect(hook.current().trim()).toBe('');
    await waitFor(() => {
      expect(hook.current()).toBe(title);
    });
    hook.unmount();
    expect(titleAt(path).current()).toBe(title);
  });

  it('says at once when it lists everything', () => {
    expect(titleAt('/transactions?accountId=all').current()).toBe('All transactions');
    expect(titleAt('/transactions?accountId=a2&q=account%20%3D%20all').current()).toBe('All transactions');
  });

  it('waits to name the account a search names', async () => {
    localStorage.setItem('budget.last.account-title.first', 'Current');
    const hook = titleAt('/transactions?q=account%20%3D%20Joint');
    expect(hook.current().trim()).toBe('');
    await waitFor(() => {
      expect(hook.current()).toBe('Joint');
    });
  });
});
