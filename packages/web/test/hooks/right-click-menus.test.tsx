import { act, renderHook, waitFor } from '@testing-library/react';
import { buildRuleOf } from '@budget/core';
import { onlineManager } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'bun:test';
import { useWayBack } from '#src/components/domain/categories/AllDone/useWayBack.ts';
import { useTagsField } from '#src/components/domain/transactions/TagsField/useTagsField.ts';
import { useCanAdd, useHasNoAccounts } from '#src/components/domain/transactions/useCanAdd.ts';
import { useIsOnline } from '#src/lib/useIsOnline.ts';
import { useCategoryMenu } from '#src/pages/BudgetPage/GroupRows/useCategoryMenu.ts';
import { useGroupTools } from '#src/pages/BudgetPage/GroupRows/useGroupTools.ts';
import { account, onPhone } from '#test/support/harness.tsx';
import { runHook } from '#test/support/run-hook.tsx';

afterEach(() => {
  vi.unstubAllGlobals();
  onlineManager.setOnline(true);
});

const RENT = { id: 'rent', name: 'Rent' };

const menuOf = ({ isSaved = true, hasTarget = false } = {}) => {
  const [onEdit, deleteTarget] = [vi.fn(), vi.fn()];
  const tools = { onEdit, lineEdits: { deleteTarget }, savedCategory: () => (isSaved ? RENT : undefined) };
  const category = { ...RENT, targetRule: hasTarget ? buildRuleOf({ amount: 500 }) : null };
  const { result } = renderHook(() => useCategoryMenu({ category, tools } as never));
  return { menu: result.current, onEdit, deleteTarget, category };
};

describe('useCategoryMenu', () => {
  it('edits or deletes the category', () => {
    const { menu, onEdit } = menuOf();
    menu.edit();
    expect(onEdit).toHaveBeenLastCalledWith({ kind: 'category', category: RENT, isDeleting: false });
    menu.remove();
    expect(onEdit).toHaveBeenLastCalledWith({ kind: 'category', category: RENT, isDeleting: true });
    expect(menu.isDisabled).toBe(false);
  });

  it('deletes its target only where there is one', () => {
    expect(menuOf().menu.deleteTarget).toBeUndefined();
    const { menu, deleteTarget, category } = menuOf({ hasTarget: true });
    menu.deleteTarget?.();
    expect(deleteTarget).toHaveBeenCalledWith(category);
  });

  it('waits for a new category to be saved', () => {
    expect(menuOf({ isSaved: false }).menu.isDisabled).toBe(true);
  });
});

describe('useGroupTools', () => {
  it('adds to the group, edits it or deletes it', () => {
    const onEdit = vi.fn();
    const savedGroup = { id: 'g1', name: 'Bills' } as never;
    const { result } = renderHook(() => useGroupTools({ savedGroup, onEdit }));
    result.current.add();
    expect(onEdit).toHaveBeenLastCalledWith({ kind: 'new-category', group: savedGroup });
    result.current.edit();
    expect(onEdit).toHaveBeenLastCalledWith({ kind: 'group', group: savedGroup });
    result.current.remove();
    expect(onEdit).toHaveBeenLastCalledWith({ kind: 'group', group: savedGroup, isDeleting: true });
  });

  it('knows there’s no mouse on a phone, and waits for a new group to be saved', () => {
    onPhone();
    const { result } = renderHook(() => useGroupTools({ savedGroup: undefined, onEdit: vi.fn() }));
    expect(result.current).toMatchObject({ hasMouse: false, isDisabled: true });
  });
});

describe('useTagsField', () => {
  it('offers the tags already used', async () => {
    const hook = runHook(useTagsField, { routes: { 'GET /api/tags': [{ tag: 'holiday', count: 2 }] } });
    expect(hook.current().options).toEqual([]);
    await waitFor(() => {
      expect(hook.current().options).toEqual([{ value: 'holiday', label: 'holiday' }]);
    });
  });
});

describe('useCanAdd', () => {
  it('needs an account to add to', async () => {
    const hook = runHook(useCanAdd, { routes: { 'GET /api/accounts': [account()] } });
    expect(hook.current()).toBe(false);
    await waitFor(() => {
      expect(hook.current()).toBe(true);
    });
  });
});

describe('useHasNoAccounts', () => {
  it('is on only once there are known to be no accounts', async () => {
    const hook = runHook(useHasNoAccounts, { routes: { 'GET /api/accounts': [] } });
    expect(hook.current()).toBe(false);
    await waitFor(() => {
      expect(hook.current()).toBe(true);
    });
  });
});

describe('useIsOnline', () => {
  it('follows the connection', () => {
    const { result } = renderHook(useIsOnline);
    expect(result.current).toBe(true);
    act(() => {
      onlineManager.setOnline(false);
    });
    expect(result.current).toBe(false);
  });
});

describe('useWayBack', () => {
  it.each([
    { under: undefined, words: 'Go to Home' },
    { under: '/', words: 'Back to Home' },
    { under: '/budget/2026-12', words: 'Back to Budget' },
    { under: '/transactions', words: 'Back' },
  ])('says “$words” over $under', ({ under, words }) => {
    const state = under === undefined ? null : { under: { pathname: under, search: '', hash: '' } };
    const hook = runHook(useWayBack, { path: { pathname: '/categorise', state } as never });
    expect(hook.current()).toBe(words);
  });
});
