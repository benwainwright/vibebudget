import { act, renderHook, waitFor } from '@testing-library/react';
import { getCurrentMonth, INCOME_CATEGORY_ID, type Account, type Category } from '@budget/core';
import { describe, expect, it, vi } from 'bun:test';
import { getTemporaryId } from '#src/cache/temporary-id.ts';
import { useCategoryEdits } from '#src/budget/useCategoryEdits.ts';
import { useCategoryForm } from '#src/components/features/budget/CategoryEditor/CategoryForm/useCategoryForm.ts';
import { useDeleteWithMove } from '#src/components/features/budget/CategoryEditor/DeleteWithMove/useDeleteWithMove.ts';
import { useGroupForm } from '#src/components/features/budget/CategoryEditor/GroupForm/useGroupForm.ts';
import { useNewForm } from '#src/components/features/budget/CategoryEditor/NewForm/useNewForm.ts';
import { useCategoryField } from '#src/components/domain/categories/CategoryField/useCategoryField.ts';
import { useCategorySheet } from '#src/components/domain/categories/CategorySheet/useCategorySheet.ts';
import { useCategoryChoices } from '#src/components/domain/categories/CategorySelect/useCategoryChoices.ts';
import { useCategoryPicker } from '#src/components/domain/categories/CategoryPicker/useCategoryPicker.ts';
import { useCategoryList } from '#src/components/domain/categories/CategorySelect/useCategoryList.ts';
import { useCategorySummary } from '#src/components/features/budget/CategorySummary/useCategorySummary.ts';
import { useSummaryResets } from '#src/components/features/budget/CategorySummary/SummaryResets/useSummaryResets.ts';
import { useDashboardCustomiser } from '#src/components/features/home/DashboardCustomiser/useDashboardCustomiser.ts';
import { useLazyCategorySelect } from '#src/components/domain/categories/LazyCategorySelect/useLazyCategorySelect.ts';
import { NONE_OPTION, SPLIT_OPTION } from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { budget } from '#test/support/budget-page.tsx';
import { account, onPhone } from '#test/support/harness.tsx';
import { runHook } from '#test/support/run-hook.tsx';

const category = (id: string, fields: Partial<Category> = {}) => ({
  id,
  groupId: 'g1',
  name: id,
  sortOrder: 1,
  hidden: false,
  potId: null,
  ...fields,
});
const rent = category('rent', { name: 'Rent', sortOrder: 2 });
const power = category('power', { name: 'Power', hidden: true });
const food = category('food', { name: 'Food', groupId: 'g2' });
const bills = { id: 'g1', name: 'Bills', sortOrder: 2, potId: null };
const living = { id: 'g2', name: 'Living', sortOrder: 1, potId: null };
const data = { groups: [bills, living], categories: [rent, power, food] };
const ok = { ok: true };
const routes = { 'GET /api/categories': data, [`GET /api/budget/${getCurrentMonth()}`]: budget() };

const editRent = () => {
  const hook = runHook(() => useCategoryForm({ category: rent, data, edits: useCategoryEdits() }), {
    routes: { 'PATCH /api/categories/rent': ok, 'PUT /api/categories/order': ok },
  });
  hook.queryClient.setQueryData(['categories'], data);
  return hook;
};

describe('useCategoryForm', () => {
  it('saves only what changed', async () => {
    const hook = editRent();
    await hook.act(({ setPotId, setHidden }) => {
      setPotId('p1');
      setHidden(true);
    });
    await hook.act(({ save }) => {
      save('Mortgage');
    });
    expect(hook.api.requests.map(({ method }) => method)).toEqual(['PATCH']);
    expect(hook.api.bodies('PATCH', '/api/categories/rent')).toEqual([{ name: 'Mortgage', potId: 'p1', hidden: true }]);
  });

  it('moves the category to another group', async () => {
    const hook = editRent();
    expect(hook.current().groups.map(({ id }) => id)).toEqual(['g2', 'g1']);
    await hook.act(({ setGroupId }) => {
      setGroupId('g2');
    });
    await hook.act(({ save }) => {
      save('Rent');
    });
    expect(hook.api.requests.map(({ path }) => path)).toEqual(['/api/categories/rent', '/api/categories/order']);
    expect(hook.api.bodies('PATCH', '/api/categories/rent')).toEqual([{ groupId: 'g2' }]);
  });
});

describe('useGroupForm', () => {
  it('counts what’s in the group and saves only what changed', async () => {
    const hook = runHook(() => useGroupForm({ group: bills, data, edits: useCategoryEdits() }), {
      routes: { 'PATCH /api/groups/g1': ok },
    });
    hook.queryClient.setQueryData(['categories'], data);
    expect(hook.current()).toMatchObject({ own: [rent, power], hidden: 1 });
    await hook.act(({ save }) => {
      save('Bills');
    });
    expect(hook.api.requests).toEqual([]);
    await hook.act(({ setPotId }) => {
      setPotId('p1');
    });
    await hook.act(({ save }) => {
      save('Home');
    });
    expect(hook.api.bodies('PATCH', '/api/groups/g1')).toEqual([{ name: 'Home', potId: 'p1' }]);
  });
});

describe('useDeleteWithMove', () => {
  it('remembers where to move things', () => {
    const { result } = renderHook(useDeleteWithMove);
    expect(result.current.moveTo).toBeNull();
    act(() => {
      result.current.setMoveTo('food');
    });
    expect(result.current.moveTo).toBe('food');
  });
});

describe('useNewForm', () => {
  it('starts with no name', () => {
    const { result } = renderHook(useNewForm);
    expect(result.current.name).toBe('');
    act(() => {
      result.current.setName('Holidays');
    });
    expect(result.current.name).toBe('Holidays');
  });
});

describe('useCategoryChoices', () => {
  it('lists categories in order, with what each has left', async () => {
    const hook = runHook(() => useCategoryChoices({ value: null }), { routes });
    await waitFor(() => {
      expect(hook.current().find(({ id }) => id === 'rent')?.available).toBe(10_000);
    });
    expect(hook.current()).toMatchObject([
      { id: INCOME_CATEGORY_ID, name: 'Ready to Assign', group: '', available: null },
      { id: 'food', name: 'Food', group: 'Living', available: null },
      { id: 'power', name: 'Power', group: 'Bills', available: -500 },
      { id: 'rent', name: 'Rent', group: 'Bills', available: 10_000 },
    ]);
  });

  it('leaves out a category that’s still being added', async () => {
    const adding = { ...data, categories: [...data.categories, category(getTemporaryId(), { name: 'Dog' })] };
    const hook = runHook(() => useCategoryChoices({ value: null, isOwnOnly: true }), {
      routes: { ...routes, 'GET /api/categories': adding },
    });
    await waitFor(() => {
      expect(hook.current().map(({ name }) => name)).toEqual(['Food', 'Power', 'Rent']);
    });
  });

  it('offers only own categories, or other choices first, where asked', async () => {
    const first = [{ id: 'keep', name: 'Leave as it is', group: '', available: null, needs: 0 }];
    const hook = runHook(() => useCategoryChoices({ value: 'rent', isOwnOnly: true, first }), { routes });
    await waitFor(() => {
      expect(hook.current().map(({ id }) => id)).toEqual(['keep', 'food', 'power', 'rent']);
    });
  });
});

describe('useCategoryPicker', () => {
  it('knows what’s chosen, and closes once something is', async () => {
    const [onChange, onSplit] = [vi.fn(), vi.fn()];
    const hook = runHook(() => useCategoryPicker({ value: 'rent', onChange, onSplit }), { routes });
    await waitFor(() => {
      expect(hook.current().chosen?.name).toBe('Rent');
    });
    await hook.act(({ open }) => {
      open();
    });
    expect(hook.current().isOpen).toBe(true);
    await hook.act(({ change }) => {
      change('food');
    });
    expect(onChange).toHaveBeenCalledExactlyOnceWith('food');
    expect(hook.current().isOpen).toBe(false);
    await hook.act(({ open, split }) => {
      open();
      split?.();
    });
    expect(onSplit).toHaveBeenCalledOnce();
    expect(hook.current().isOpen).toBe(false);
  });
});

const categoryList = async (properties: { value: string | null; onSplit?: () => void; isRequired?: boolean }) => {
  const [onChange, onClose] = [vi.fn(), vi.fn()];
  const hook = runHook(() => useCategoryList({ onChange, onClose, ...properties }), { routes });
  await waitFor(() => {
    expect(hook.current().options.map(({ label }) => label)).toContain('Bills');
  });
  return { hook, onChange, onClose, labels: hook.current().options.map(({ label }) => label) };
};

describe('useCategoryList', () => {
  it('offers no category and splitting only where they make sense', async () => {
    const { labels } = await categoryList({ value: 'rent', onSplit: vi.fn() });
    expect(labels).toEqual(['Uncategorised', 'Ready to Assign', 'Living', 'Bills', 'More']);
    for (const properties of [{ value: null }, { value: 'rent', isRequired: true }]) {
      expect(await categoryList(properties)).toHaveProperty('labels', ['Ready to Assign', 'Living', 'Bills']);
    }
  });

  it('tells choosing, clearing, splitting and closing apart', async () => {
    const onSplit = vi.fn();
    const { hook, onChange, onClose } = await categoryList({ value: 'rent', onSplit });
    const { choose, onOpenChange } = hook.current();
    for (const option of ['food', NONE_OPTION, undefined, SPLIT_OPTION]) {
      choose(option);
    }
    expect(onChange.mock.calls).toEqual([['food'], [null], [null]]);
    expect(onSplit).toHaveBeenCalledOnce();
    onOpenChange(true);
    expect(onClose).not.toHaveBeenCalled();
    onOpenChange(false);
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('useCategoryList’s focus', () => {
  it('goes to a list that’s drawn open, without scrolling the page', () => {
    const focus = vi.fn();
    const shown: { onClose?: () => void } = {};
    const { current, rerender } = runHook(() => useCategoryList({ value: null, onChange: vi.fn(), onClose: shown.onClose }), { routes });
    current().list.current = { focus, blur: vi.fn(), scrollTo: vi.fn(), nativeElement: document.createElement('div') };
    rerender();
    expect(focus).not.toHaveBeenCalled();
    shown.onClose = vi.fn();
    rerender();
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
  });
});

const lazily = (properties: { value: string | null; onSplit?: () => void }) => {
  const onChange = vi.fn();
  const { result } = renderHook(() =>
    useLazyCategorySelect({ label: 'Category', categories: data.categories, accounts: [], onChange, ...properties }),
  );
  act(() => {
    result.current.open();
  });
  return { result, onChange };
};

describe('useLazyCategorySelect', () => {
  it('closes once a category is chosen', () => {
    const { result, onChange } = lazily({ value: 'rent' });
    expect(result.current).toMatchObject({ isListOpen: true, isSheetOpen: false, name: 'Rent', split: undefined });
    act(() => {
      result.current.change('food');
    });
    expect(onChange).toHaveBeenCalledWith('food');
    expect(result.current.isListOpen).toBe(false);
  });

  it('opens a sheet instead on a phone', () => {
    onPhone();
    const { result } = lazily({ value: 'transfer:gone' });
    expect(result.current).toMatchObject({ isListOpen: false, isSheetOpen: true, isTransfer: true });
  });

  it('closes on the way to splitting', () => {
    const onSplit = vi.fn();
    const { result } = lazily({ value: null, onSplit });
    expect(result.current.name).toBe('');
    act(() => {
      result.current.split?.();
    });
    expect(onSplit).toHaveBeenCalledOnce();
    expect(result.current.isListOpen).toBe(false);
  });
});

const isPhone = () => renderHook(() => useCategoryField({ opensPanel: false, onOpen: vi.fn() })).result.current.isPhone;

const isOpenedBy = (isPanel: boolean, key: Partial<KeyboardEvent>) => {
  const onOpen = vi.fn();
  const { result } = renderHook(() => useCategoryField({ opensPanel: isPanel, onOpen }));
  result.current.openByKey({ preventDefault: vi.fn(), ...key } as never);
  return onOpen.mock.calls.length === 1;
};

describe('useCategoryField', () => {
  it('knows a phone from anything wider', () => {
    expect(isPhone()).toBe(false);
    onPhone();
    expect(isPhone()).toBe(true);
  });

  it('opens a list on the down arrow or typing, and a panel only on the arrow', () => {
    expect(['ArrowDown', 'r', ' ', 'Tab', 'Enter'].map((key) => isOpenedBy(false, { key }))).toEqual([true, true, false, false, false]);
    expect(['ArrowDown', 'r'].map((key) => isOpenedBy(true, { key }))).toEqual([true, false]);
    expect(isOpenedBy(false, { key: 'c', ctrlKey: true })).toBe(false);
    expect(isOpenedBy(false, { key: 'c', metaKey: true })).toBe(false);
    expect(isOpenedBy(false, { key: 'c', altKey: true })).toBe(false);
  });
});

const sheet = async (properties: { value: string | null; transferAccounts?: Account[]; onSplit?: () => void }) => {
  const onChange = vi.fn();
  const hook = runHook(() => useCategorySheet({ onChange, ...properties }), { routes });
  await waitFor(() => {
    expect(hook.current().shown.map(({ id }) => id)).toContain('rent');
  });
  return { hook, onChange, names: () => hook.current().shown.map(({ name }) => name) };
};

describe('useCategorySheet', () => {
  const savings = { ...account({ id: 'acc-2', name: 'Savings' }), type: 'savings' } as Account;

  it('offers all that the dropdown does, and only where it makes sense', async () => {
    const all = await sheet({ value: 'rent', transferAccounts: [savings], onSplit: vi.fn() });
    expect(all.names()).toEqual([
      'Uncategorised',
      'Ready to Assign',
      'Food',
      'Power',
      'Rent',
      'Transfer: Savings',
      'Split across categories…',
    ]);
    const least = await sheet({ value: null });
    expect(least.names()).toEqual(['Ready to Assign', 'Food', 'Power', 'Rent']);
  });

  it('searches, and tells choosing, clearing, transferring and splitting apart', async () => {
    const onSplit = vi.fn();
    const { hook, onChange, names } = await sheet({ value: 'rent', transferAccounts: [savings], onSplit });
    await hook.act(({ shown, onPick }) => {
      for (const choice of shown) {
        onPick(choice);
      }
    });
    expect(onChange.mock.calls).toEqual([[null], [INCOME_CATEGORY_ID], ['food'], ['power'], ['rent'], ['transfer:acc-2']]);
    expect(onSplit).toHaveBeenCalledOnce();
    await hook.act(({ setSearch }) => {
      setSearch(' SAV ');
    });
    expect(names()).toEqual(['Transfer: Savings']);
  });
});

describe('useCategorySummary', () => {
  it('adds up the ticked categories', () => {
    const lines = budget()
      .groups.flatMap((group) => group.categories)
      .filter(({ id }) => ['rent', 'power'].includes(id));
    const { result } = renderHook(() => useCategorySummary({ categories: lines }));
    expect(result.current).toMatchObject({ totals: { assigned: 100_000, activity: -90_500, available: 9500, overfunded: null } });
  });
});

describe('useSummaryResets', () => {
  const [bills] = budget().groups;
  const lines = bills!.categories.map((line) => ({ ...line, surplus: line.id === 'rent' ? 4000 : null }));
  const shown = { ...budget(), month: getCurrentMonth(), groups: [{ ...bills!, categories: lines }] };
  const chosen = lines.filter(({ id }) => id === 'rent');
  const path = `/api/budget/${getCurrentMonth()}`;

  const resetting = (overfunded: number | null = 4000) => {
    const hook = runHook(() => useSummaryResets({ month: getCurrentMonth(), categories: chosen, overfunded }), {
      routes: { [`POST ${path}/reset-overfunded`]: ok, [`POST ${path}/reset-available`]: ok },
    });
    hook.queryClient.setQueryData(['budget', getCurrentMonth()], shown);
    return hook;
  };

  it.each([
    { reset: 'overfunded', assigned: 96_000, available: 6000, surplus: 0 },
    { reset: 'available', assigned: 90_000, available: 0, surplus: -6000 },
  ] as const)('shows the money given back at once when resetting what’s $reset', async ({ reset, ...after }) => {
    const hook = resetting();
    await hook.act(({ setConfirming }) => {
      setConfirming(reset);
    });
    expect(hook.api.requests).toEqual([]);
    await hook.act(({ confirm }) => {
      confirm();
    });
    expect(hook.api.bodies('POST', `${path}/reset-${reset}`)).toEqual([{ categoryIds: ['rent'] }]);
    const [group] = hook.queryClient.getQueryData<typeof shown>(['budget', getCurrentMonth()])!.groups;
    expect(group!.categories.find(({ id }) => id === 'rent')).toMatchObject(after);
    expect(group!.categories.find(({ id }) => id === 'power')).toMatchObject({ assigned: 0, available: -500 });
  });

  it('has no overfunding to reset when there is none, or it isn’t known', () => {
    expect(resetting().current().canResetOverfunded).toBe(true);
    expect(resetting(0).current().canResetOverfunded).toBe(false);
    expect(resetting(null).current().canResetOverfunded).toBe(false);
  });
});

describe('useDashboardCustomiser', () => {
  it('offers the categories by group, in order', async () => {
    const hook = runHook(useDashboardCustomiser, { routes });
    expect(hook.current().options).toEqual([]);
    await waitFor(() => {
      expect(hook.current().options).toEqual([
        { label: 'Living', title: 'Living', options: [{ value: 'food', label: 'Food' }] },
        {
          label: 'Bills',
          title: 'Bills',
          options: [
            { value: 'power', label: 'Power' },
            { value: 'rent', label: 'Rent' },
          ],
        },
      ]);
    });
  });
});
