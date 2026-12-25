import { act, renderHook, waitFor } from '@testing-library/react';
import { currentMonth, type BudgetMonth } from '@budget/core';
import { describe, expect, it, vi } from 'vitest';
import { useBudgetChange } from '../../src/budget/useBudgetChange.ts';
import { useCategoryEdits } from '../../src/budget/useCategoryEdits.ts';
import { useCollapsedGroups } from '../../src/budget/useCollapsedGroups.ts';
import { useLineEdits } from '../../src/budget/useLineEdits.ts';
import { useMoveMoney } from '../../src/budget/useMoveMoney.ts';
import { usePanelCategory } from '../../src/budget/usePanelCategory.ts';
import { usePanelMonth } from '../../src/budget/usePanelMonth.ts';
import { useTicked } from '../../src/budget/useTicked.ts';
import { budget, month } from '../BudgetPageFixtures.tsx';
import { runHook } from './run-hook.tsx';

const LINE = `/api/budget/${month}/categories/rent`;
const RULE = { kind: 'monthly', mode: 'add', amount: 5000, dueDate: null, repeat: true, every: 1, unit: 'month' } as const;

type Runner = Pick<ReturnType<typeof runHook>, 'queryClient'>;
const keepBudget = ({ queryClient }: Runner) => {
  queryClient.setQueryData(['budget', month], budget());
};
const rentIn = ({ queryClient }: Runner) =>
  queryClient
    .getQueryData<BudgetMonth>(['budget', month])
    ?.groups.flatMap((group) => group.categories)
    .find((line) => line.id === 'rent');

describe('useBudgetChange', () => {
  it('shows a change to the month straight away, and puts it back if it can’t be saved', async () => {
    const saving = Promise.withResolvers();
    const hook = runHook(() =>
      useBudgetChange(month, { save: () => saving.promise, show: (shown, readyToAssign: number) => ({ ...shown, readyToAssign }) }),
    );
    keepBudget(hook);
    await hook.act(({ mutate }) => {
      mutate(7);
    });
    expect(hook.queryClient.getQueryData(['budget', month])).toMatchObject({ readyToAssign: 7 });
    await hook.act(() => {
      saving.reject(new Error('No'));
    });
    expect(hook.queryClient.getQueryData(['budget', month])).toMatchObject({ readyToAssign: 150_000 });
  });

  it('leaves a month that isn’t loaded alone', async () => {
    const show = vi.fn();
    const hook = runHook(() => useBudgetChange(month, { save: () => Promise.resolve(), show }));
    await hook.act(({ mutateAsync }) => mutateAsync('anything'));
    expect(show).not.toHaveBeenCalled();
  });
});

describe('useCategoryEdits', () => {
  it('sends each edit where it belongs', async () => {
    const ok = { ok: true };
    const hook = runHook(useCategoryEdits, {
      routes: {
        'POST /api/groups': ok,
        'PATCH /api/groups/g1': ok,
        'DELETE /api/groups/g1': ok,
        'PUT /api/groups/order': ok,
        'POST /api/categories': ok,
        'PATCH /api/categories/c1': ok,
        'DELETE /api/categories/c1': ok,
        'PUT /api/categories/order': ok,
      },
    });
    const category = { id: 'c1', groupId: 'g1', name: 'Rent', sortOrder: 1, hidden: false, potId: null };
    hook.queryClient.setQueryData(['categories'], {
      groups: [{ id: 'g1', name: 'Bills', sortOrder: 1, potId: null }],
      categories: [category],
    });
    await hook.act(({ updateCategory }) => updateCategory.mutateAsync({ id: 'c1', name: 'Mortgage' }));
    expect(hook.queryClient.getQueryData(['categories'])).toMatchObject({ categories: [{ name: 'Mortgage' }] });
    await hook.act(({ removeCategory }) => removeCategory.mutateAsync({ id: 'c1', moveTo: null }));
    expect(hook.queryClient.getQueryData(['categories'])).toMatchObject({ categories: [] });
    expect(hook.api.bodies('PATCH', '/api/categories/c1')).toEqual([{ name: 'Mortgage' }]);
  });
});

describe('useCollapsedGroups', () => {
  it('remembers which groups are closed', () => {
    const { result } = renderHook(useCollapsedGroups);
    for (const id of ['g1', 'g2', 'g1']) {
      act(() => {
        result.current[1](id);
      });
    }
    expect([...result.current[0]]).toEqual(['g2']);
    expect([...renderHook(useCollapsedGroups).result.current[0]]).toEqual(['g2']);
  });
});

describe('useLineEdits', () => {
  it('saves what’s assigned, the target and whether it’s snoozed, showing each at once', async () => {
    const ok = { ok: true };
    const routes = { [`PUT ${LINE}`]: ok, [`PUT ${LINE}/target`]: ok, [`DELETE ${LINE}/target`]: ok, [`PUT ${LINE}/target/snooze`]: ok };
    const hook = runHook(() => useLineEdits(month), { routes });
    keepBudget(hook);
    await hook.act(({ assign }) => assign.mutateAsync({ categoryId: 'rent', amount: 90_000 }));
    expect(rentIn(hook)).toMatchObject({ assigned: 90_000, available: 0 });
    await hook.act(({ setTarget }) => setTarget.mutateAsync({ categoryId: 'rent', rule: RULE }));
    expect(rentIn(hook)).toMatchObject({ targetRule: RULE });
    await hook.act(({ snooze }) => snooze.mutateAsync({ categoryId: 'rent', snoozed: true }));
    expect(rentIn(hook)).toMatchObject({ targetSnoozed: true });
    await hook.act(({ resetTarget }) => resetTarget.mutateAsync({ categoryId: 'rent', before: { ...RULE, amount: 700 } }));
    expect(rentIn(hook)).toMatchObject({ targetRule: { amount: 700 } });
    await hook.act(({ setTarget }) => setTarget.mutateAsync({ categoryId: 'rent', rule: null }));
    expect(hook.api.bodies('PUT', `${LINE}/target`)).toEqual([RULE, { amount: null }]);
    expect(hook.api.bodies('PUT', `${LINE}/target/snooze`)).toEqual([{ snoozed: true }]);
  });
});

describe('useMoveMoney', () => {
  it('moves money between two categories', async () => {
    const hook = runHook(() => useMoveMoney(month), { routes: { [`POST /api/budget/${month}/move`]: { ok: true } } });
    keepBudget(hook);
    const move = { fromCategoryId: 'rent', toCategoryId: 'power', amount: 500 };
    await hook.act(({ mutateAsync }) => mutateAsync(move));
    expect(rentIn(hook)).toMatchObject({ available: 9500 });
    expect(hook.api.bodies('POST', `/api/budget/${month}/move`)).toEqual([move]);
  });
});

describe('usePanelMonth', () => {
  it('goes by the address, or today without one', () => {
    expect(runHook(usePanelMonth, { path: '/cover/rent?month=2026-11' }).current()).toEqual({ month: '2026-11', fromBudget: true });
    expect(runHook(usePanelMonth).current()).toEqual({ month: currentMonth(), fromBudget: false });
  });
});

describe('usePanelCategory', () => {
  it('finds the category named in the address, and its group', async () => {
    const hook = runHook(usePanelCategory, {
      path: `/cover/rent?month=${month}`,
      at: '/cover/:categoryId',
      routes: { [`GET /api/budget/${month}`]: budget() },
    });
    await waitFor(() => {
      expect(hook.current()).toMatchObject({ categoryId: 'rent', line: { name: 'Rent' }, group: { name: 'Bills' } });
    });
  });

  it('finds nothing without one', () => {
    expect(runHook(usePanelCategory).current()).toMatchObject({ categoryId: '', line: undefined, group: undefined });
  });
});

describe('useTicked', () => {
  it('ticks, unticks and clears', () => {
    const { result } = renderHook(useTicked);
    act(() => {
      result.current.tick(['rent', 'power'], true);
      result.current.tick(['rent'], false);
    });
    expect([...result.current.ticked]).toEqual(['power']);
    act(() => {
      result.current.clear();
    });
    expect(result.current.ticked.size).toBe(0);
  });
});
