import { addDays, getCurrentMonth, getLastDayOf } from '@budget/core';
import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';
import { findToday } from '#src/lib/find-today.ts';
import { useBudgetSummary } from '#src/pages/DashboardPage/BudgetSummary/useBudgetSummary.ts';
import { useRunningOut } from '#src/pages/DashboardPage/RunningOut/useRunningOut.ts';
import { budget } from '#test/support/budget-page.tsx';
import { runHook } from '#test/support/run-hook.tsx';

const MONTH = getCurrentMonth();
const paces = [
  { categoryId: 'power', name: 'Power', runsOutOn: `${MONTH}-23` },
  { categoryId: 'rent', name: 'Rent', runsOutOn: null },
];

describe('useRunningOut', () => {
  it('lists only the categories likely to run out, and counts the days left', async () => {
    const hook = runHook(useRunningOut, { routes: { 'GET /api/dashboard': { paces } } });
    expect(hook.current()).toMatchObject({ month: MONTH, paces: [] });
    await waitFor(() => {
      expect(hook.current().paces.map(({ name }) => name)).toEqual(['Power']);
    });
    expect(addDays(findToday(), hook.current().daysLeft)).toBe(getLastDayOf(MONTH));
  });
});

describe('useBudgetSummary', () => {
  it('waits for how each category is doing, so that nothing moves when it arrives', async () => {
    const routes = { 'GET /api/dashboard': { paces }, [`GET /api/budget/${MONTH}`]: budget() };
    const hook = runHook(() => useBudgetSummary(['power']), { routes });
    expect(hook.current().isLoading).toBe(true);
    await waitFor(() => {
      expect(hook.current().isLoading).toBe(false);
    });
    expect(hook.current().paces.get('power')).toMatchObject({ runsOutOn: `${MONTH}-23` });
  });
});
