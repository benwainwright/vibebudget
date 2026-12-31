import { waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'bun:test';
import { useAutoBudget, useRebudget } from '#src/auto-budget/useAutoBudget.ts';
import { LAST_RUN_KEY, useAutoBudgetRuns } from '#src/auto-budget/useAutoBudgetRuns.ts';
import { useMarkAutoBudgetSeen } from '#src/auto-budget/useMarkAutoBudgetSeen.ts';
import { useAutoBudgetNotice } from '#src/components/features/frame/AutoBudgetNotice/useAutoBudgetNotice.ts';
import { runHook } from '#test/support/run-hook.tsx';

const DONE = { id: 'r9', assigned: 2500, freed: 0, left: 0, pots: { made: [], plan: null, busy: false } };
const run = (id: string, fields: Record<string, unknown> = {}) => ({
  id,
  status: 'done',
  startedAt: `2026-12-1${id.slice(1)}T00:00:00Z`,
  trigger: { kind: 'income' },
  ...fields,
});
const RUNS = 'GET /api/budget/auto/runs';
const shown = () => document.body;

describe('useAutoBudget', () => {
  it('runs it, says what it did and remembers the run', async () => {
    const hook = runHook(useAutoBudget, { routes: { 'POST /api/budget/auto': DONE } });
    await hook.act(({ mutateAsync }) => mutateAsync());
    expect(shown()).toHaveTextContent('Auto budget assigned £25.00');
    expect(localStorage.getItem(LAST_RUN_KEY)).toBe('r9');
  });

  it('says why it failed', async () => {
    const hook = runHook(useAutoBudget, { routes: { 'POST /api/budget/auto': { status: 500, body: { error: 'Out of puff' } } } });
    await hook.act(({ mutate }) => {
      mutate();
    });
    await waitFor(() => {
      expect(shown()).toHaveTextContent('Out of puff');
    });
  });
});

describe('useRebudget', () => {
  it('empties the month and the later ones before it budgets again', async () => {
    const hook = runHook(useRebudget, {
      routes: { 'POST /api/budget/2026-12/reset-onwards': { ok: true }, 'POST /api/budget/auto': DONE },
    });
    await hook.act(({ mutateAsync }) => mutateAsync('2026-12'));
    expect(hook.api.requests.map(({ path }) => path)).toEqual(['/api/budget/2026-12/reset-onwards', '/api/budget/auto']);
  });
});

describe('useAutoBudgetRuns', () => {
  it('fetches the budget afresh only when there’s a run it hasn’t seen finish', async () => {
    const replies = [
      { runs: [run('r2', { status: 'running' }), run('r1')], unseen: 0 },
      { runs: [run('r2'), run('r1')], unseen: 1 },
    ];
    const hook = runHook(useAutoBudgetRuns, { routes: { [RUNS]: () => replies.shift() } });
    const refetched = vi.spyOn(hook.queryClient, 'invalidateQueries');
    await waitFor(() => {
      expect(localStorage.getItem(LAST_RUN_KEY)).toBe('r1');
    });
    expect(refetched).not.toHaveBeenCalled();
    await hook.act(({ refetch }) => refetch());
    await waitFor(() => {
      expect(localStorage.getItem(LAST_RUN_KEY)).toBe('r2');
    });
    expect(refetched).toHaveBeenCalledWith({ queryKey: ['budget'] });
  });
});

describe('useMarkAutoBudgetSeen', () => {
  it('counts only later runs it started by itself as unseen', async () => {
    const hook = runHook(useMarkAutoBudgetSeen, { routes: { 'POST /api/budget/auto/runs/seen': { ok: true } } });
    const runs = [run('r3'), run('r4', { trigger: { kind: 'manual' } }), run('r2'), run('r1')];
    hook.queryClient.setQueryData(['auto-budget-runs'], { runs, unseen: 3 });
    await hook.act(({ mutateAsync }) => mutateAsync('2026-12-12T00:00:00Z'));
    expect(hook.queryClient.getQueryData(['auto-budget-runs'])).toMatchObject({ unseen: 1 });
    expect(hook.api.bodies('POST', '/api/budget/auto/runs/seen')).toEqual([{ startedAt: '2026-12-12T00:00:00Z' }]);
  });
});

describe('useAutoBudgetNotice', () => {
  const runs = [run('r3', { status: 'running' }), run('r2', { trigger: { kind: 'manual' } }), run('r1')];
  const noticeRoutes = () => {
    const seen = new Set<string>();
    return {
      [RUNS]: () => ({ runs, unseen: seen.size === 0 ? 1 : 0 }),
      'POST /api/budget/auto/runs/seen': () => {
        seen.add('r3');
        return { ok: true };
      },
    };
  };

  it('gives the run in progress and the newest that ran by itself', async () => {
    const hook = runHook(useAutoBudgetNotice, { routes: noticeRoutes() });
    await waitFor(() => {
      expect(hook.current().running?.id).toBe('r3');
    });
    expect(hook.current()).toMatchObject({ newest: { id: 'r3' }, unseen: 1 });
    await hook.act(({ markSeen }) => {
      markSeen('2026-12-13T00:00:00Z');
    });
    await waitFor(() => {
      expect(hook.current()).toMatchObject({ newest: undefined, unseen: 0 });
    });
    await hook.act(({ openRun }) => {
      openRun('r3');
    });
    expect(hook.address()).toBe('/history?show=auto&run=r3');
  });

  it('comes back when the server doesn’t hear that it was seen', async () => {
    const hook = runHook(useAutoBudgetNotice, {
      routes: { ...noticeRoutes(), 'POST /api/budget/auto/runs/seen': { status: 500, body: { error: 'Down' } } },
    });
    await waitFor(() => {
      expect(hook.current().unseen).toBe(1);
    });
    await hook.act(({ markSeen }) => {
      markSeen('2026-12-13T00:00:00Z');
    });
    await waitFor(() => {
      expect(shown()).toHaveTextContent('Down');
    });
    await waitFor(() => {
      expect(hook.current()).toMatchObject({ newest: { id: 'r3' }, unseen: 1 });
    });
  });

  it('keeps quiet on the history page', async () => {
    const hook = runHook(useAutoBudgetNotice, { path: '/history', routes: noticeRoutes() });
    await waitFor(() => {
      expect(hook.queryClient.getQueryData(['auto-budget-runs'])).toBeDefined();
    });
    expect(hook.current()).toMatchObject({ running: undefined, newest: undefined, unseen: 0 });
  });
});
