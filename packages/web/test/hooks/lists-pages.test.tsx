import { act, renderHook, waitFor } from '@testing-library/react';
import { toIsoDate, TRANSFER_CATEGORY_ID, type PayeeSummary, type RecurringSummary, type Rule, type Transaction } from '@budget/core';
import { describe, expect, it, vi } from 'bun:test';
import { TRANSACTION_LISTS } from '#src/cache/transaction-lists.ts';
import { listMergedPayees, withMergedPayee } from '#src/pages/PayeesPage/MergeForm/merged.ts';
import { useMergeForm } from '#src/pages/PayeesPage/MergeForm/useMergeForm.ts';
import { useDuplicates } from '#src/pages/PayeesPage/Payees/useDuplicates.ts';
import { useMerging } from '#src/pages/PayeesPage/Payees/useMerging.ts';
import { usePayeeList } from '#src/pages/PayeesPage/Payees/usePayeeList.ts';
import { usePayeesPage } from '#src/pages/PayeesPage/usePayeesPage.ts';
import { usePayeeTags } from '#src/components/domain/payees/PayeeTags/usePayeeTags.ts';
import { useSimilarPayees } from '#src/pages/PayeesPage/SimilarPayees/useSimilarPayees.ts';
import { useEditedSchedule } from '#src/pages/RecurringPage/useEditedSchedule.ts';
import { useRecurringPage } from '#src/pages/RecurringPage/useRecurringPage.ts';
import { useScheduleChanges } from '#src/pages/RecurringPage/useScheduleChanges.ts';
import { useSorting } from '#src/lib/useSorting.ts';
import { useUndoSettled } from '#src/pages/RecurringPage/useUndoSettled.ts';
import { useRuleChanges } from '#src/pages/RulesPage/useRuleChanges.ts';
import { useRulesPage } from '#src/pages/RulesPage/useRulesPage.ts';
import { transaction } from '#test/support/harness.tsx';
import { gym, netflix, rent } from '#test/support/recurring-page.tsx';
import { coffee, londis } from '#test/support/rules-page.tsx';
import { runHook, submitted } from '#test/support/run-hook.tsx';

const ok = { ok: true };
const payee = (name: string, tags: string[] = []) => ({ name, tags, count: 1, lastDate: '2026-12-01' }) as unknown as PayeeSummary;
const [tesco, express, cafe] = [payee('Tesco'), payee('Tesco Express'), payee('Cafe', ['treats'])] as [
  PayeeSummary,
  PayeeSummary,
  PayeeSummary,
];
const names = (payees: readonly PayeeSummary[]) => payees.map(({ name }) => name);
const schedules = [rent, gym, netflix] as unknown as RecurringSummary[];

const from = (name: string, fields = {}): Transaction => ({ ...transaction({ payee: name }), ...fields });

describe('useMergeForm', () => {
  it.each([
    { renamed: 1, rules: [], said: 'Renamed 1 transaction to Tesco' },
    { renamed: 2, rules: ['r1'], said: 'Renamed 2 transactions to Tesco and added a rule' },
  ])('says “$said”', async ({ said, ...reply }) => {
    const onDone = vi.fn();
    const hook = runHook(() => useMergeForm({ payees: [tesco, express], onDone }), { routes: { 'POST /api/payees/merge': reply } });
    const list = [...TRANSACTION_LISTS, {}];
    hook.queryClient.setQueryData(list, { pages: [{ items: [from('Tesco Express')], nextCursor: null }], pageParams: [null] });
    await hook.act(({ submit }) => {
      submit(submitted());
      expect(onDone).toHaveBeenCalledOnce();
    });
    await waitFor(() => {
      expect(document.body).toHaveTextContent(said);
    });
    expect(hook.queryClient.getQueryData(list)).toMatchObject({ pages: [{ items: [{ payee: 'Tesco' }] }] });
    expect(hook.api.bodies('POST', '/api/payees/merge')).toEqual([{ payees: ['Tesco', 'Tesco Express'], name: 'Tesco', addRules: true }]);
  });
});

const seen = (known: PayeeSummary, details: Partial<PayeeSummary>) => ({ ...known, renamedFrom: 0, ...details });

describe('merging payees before the server has', () => {
  const merge = { names: ['Tesco Express', 'Cafe'], name: 'Tesco' };

  it('adds them up under the name kept', () => {
    const before = [
      seen(express, { count: 2, lastDate: '2026-12-01', renamedFrom: 1, tags: ['shop'] }),
      payee('Other'),
      seen(cafe, { count: 3, lastDate: '2026-12-09' }),
      seen(tesco, { count: 4, lastDate: '2026-12-05' }),
    ];
    expect(listMergedPayees(before, merge)).toEqual([
      { name: 'Tesco', count: 9, lastDate: '2026-12-09', renamedFrom: 1, tags: ['shop', 'treats'] },
      payee('Other'),
    ]);
  });

  it('renames their transactions, but not transfers', () => {
    expect(withMergedPayee(from('Cafe'), merge).payee).toBe('Tesco');
    expect(withMergedPayee(from('Other'), merge).payee).toBe('Other');
    expect(withMergedPayee(from('Cafe', { categoryId: TRANSFER_CATEGORY_ID }), merge).payee).toBe('Cafe');
  });
});

describe('useDuplicates', () => {
  it('looks only when asked, and again each time', async () => {
    const hook = runHook(useDuplicates, { routes: { 'GET /api/payees/similar': [] } });
    expect(hook.api.requests).toEqual([]);
    expect(hook.current().isClear).toBe(false);
    for (const looked of [1, 2]) {
      await hook.act(({ check }) => {
        check();
      });
      await waitFor(() => {
        expect(hook.current().isClear).toBe(true);
      });
      expect(hook.api.requests).toHaveLength(looked);
    }
  });
});

describe('useMerging', () => {
  it('ticks and unticks payees', () => {
    const { result } = renderHook(() => useMerging([tesco, express, cafe]));
    act(() => {
      result.current.pick(['Tesco', 'Cafe'], true);
      result.current.pick(['Tesco'], false);
    });
    expect(names(result.current.chosen)).toEqual(['Cafe']);
  });
});

describe('usePayeeList', () => {
  it('starts at the payee linked to, then searches', async () => {
    const hook = runHook(() => usePayeeList({ linked: 'Cafe' }), { routes: { 'GET /api/payees': [tesco, express, cafe] } });
    await waitFor(() => {
      expect(names(hook.current().shown)).toEqual(['Cafe']);
    });
    expect(hook.current()).toMatchObject({ isSearched: false, knownTags: ['treats'], hasMore: false });
    await hook.act(({ searchFor }) => {
      searchFor('tesco');
    });
    expect(names(hook.current().shown)).toEqual(['Tesco', 'Tesco Express']);
    expect(hook.current().isSearched).toBe(true);
  });
});

describe('usePayeesPage', () => {
  it('takes the payee from the address', () => {
    expect(runHook(usePayeesPage, { path: '/settings/payees?payee=Cafe' }).current().linked).toBe('Cafe');
    expect(runHook(usePayeesPage).current().linked).toBe('');
  });
});

describe('usePayeeTags', () => {
  it('shows the tags on that payee at once', async () => {
    const hook = runHook(() => usePayeeTags({ payee: tesco }), { routes: { 'PUT /api/payees/tags': ok } });
    hook.queryClient.setQueryData(['payees'], [tesco, cafe]);
    await hook.act(({ save }) => save.mutateAsync(['food']));
    expect(hook.queryClient.getQueryData(['payees'])).toMatchObject([{ tags: ['food'] }, { tags: ['treats'] }]);
    expect(hook.api.bodies('PUT', '/api/payees/tags')).toEqual([{ payee: 'Tesco', tags: ['food'] }]);
  });

  it('waits for one change to be saved before sending the next, so that the last one stays', async () => {
    const first = Promise.withResolvers<typeof ok>();
    const hook = runHook(() => usePayeeTags({ payee: tesco }), { routes: { 'PUT /api/payees/tags': () => first.promise } });
    hook.queryClient.setQueryData(['payees'], [tesco]);
    const sent = () => hook.api.bodies('PUT', '/api/payees/tags');
    await hook.act(({ save }) => {
      save.mutate(['food']);
      save.mutate(['food', 'treats']);
    });
    await waitFor(() => {
      expect(hook.queryClient.getQueryData(['payees'])).toMatchObject([{ tags: ['food', 'treats'] }]);
    });
    expect(sent()).toEqual([{ payee: 'Tesco', tags: ['food'] }]);
    first.resolve(ok);
    await waitFor(() => {
      expect(sent()).toHaveLength(2);
    });
  });
});

describe('useSimilarPayees', () => {
  const metro = payee('Tesco Metro');
  const answering = async (input: { group: PayeeSummary[]; leaveOut?: string }) => {
    const hook = runHook(useSimilarPayees, { routes: { 'POST /api/payees/not-same': ok } });
    hook.queryClient.setQueryData(['payees', 'similar'], [input.group, [cafe, payee('Cafes')]]);
    await hook.act(({ notSame }) => notSame.mutateAsync(input));
    const left = hook.queryClient.getQueryData<PayeeSummary[][]>(['payees', 'similar'])?.map((group) => names(group));
    return { left, sent: hook.api.bodies('POST', '/api/payees/not-same') };
  };

  it('drops a group that isn’t the same', async () => {
    expect(await answering({ group: [tesco, express] })).toEqual({
      left: [['Cafe', 'Cafes']],
      sent: [{ payees: ['Tesco', 'Tesco Express'] }],
    });
  });

  it('leaves one payee out of a group', async () => {
    expect(await answering({ group: [tesco, express, metro], leaveOut: 'Tesco Metro' })).toEqual({
      left: [
        ['Tesco', 'Tesco Express'],
        ['Cafe', 'Cafes'],
      ],
      sent: [{ payee: 'Tesco Metro', others: ['Tesco', 'Tesco Express'] }],
    });
  });
});

describe('useEditedSchedule', () => {
  it('opens the one in the address, and forgets it once closed', async () => {
    const hook = runHook(() => useEditedSchedule(schedules), { path: '/settings/scheduled?edit=s2' });
    expect(hook.current().editing).toMatchObject({ name: 'Gym' });
    await hook.act(({ closeEditor }) => {
      closeEditor();
    });
    expect(hook.current().editing).toBeNull();
    expect(hook.address()).toBe('/settings/scheduled');
    await hook.act(({ setEditing }) => {
      setEditing('new');
    });
    expect(hook.current().editing).toBe('new');
  });
});

describe('useRecurringPage', () => {
  it('hides finished schedules until asked, and reorders only the whole list', async () => {
    const hook = runHook(useRecurringPage, { routes: { 'GET /api/recurring': schedules } });
    await waitFor(() => {
      expect(hook.current().list.map(({ name }) => name)).toEqual(['Rent', 'Gym']);
    });
    expect(hook.current().canReorder).toBe(false);
    await hook.act(({ setIsShowingInactive }) => {
      setIsShowingInactive(true);
    });
    expect(hook.current()).toMatchObject({ canReorder: true, list: [{ name: 'Rent' }, { name: 'Gym' }, { name: 'Netflix' }] });
  });
});

const changing = () => {
  const hook = runHook(useScheduleChanges, {
    routes: { 'PATCH /api/recurring/s1': ok, 'DELETE /api/recurring/s1': ok, 'PUT /api/recurring/order': ok },
  });
  hook.queryClient.setQueryData(['recurring'], [rent, gym]);
  const listed = () => hook.queryClient.getQueryData<RecurringSummary[]>(['recurring']);
  return { ...hook, listed };
};

describe('useScheduleChanges', () => {
  it('ends one today', async () => {
    const today = toIsoDate(new Date());
    const hook = changing();
    await hook.act(({ cancel }) => cancel.mutateAsync(rent as never));
    expect(hook.listed()?.[0]).toMatchObject({ nextDue: null, query: expect.stringContaining(today) as unknown });
    expect(hook.listed()?.[1]).toEqual<unknown>(gym);
  });

  it('unlinks the transactions of one that’s deleted', async () => {
    const hook = changing();
    const list = ['transactions', 'list', {}];
    const items = [transaction({ id: 't1', recurringId: 's1' }), transaction({ id: 't2', recurringId: 's2' })];
    hook.queryClient.setQueryData(list, { pages: [{ items, nextCursor: null }], pageParams: [null] });
    await hook.act(({ remove }) => {
      remove(rent as never);
    });
    expect(hook.listed()).toEqual<unknown>([gym]);
    expect(hook.queryClient.getQueryData(list)).toMatchObject({ pages: [{ items: [{ recurringId: null }, { recurringId: 's2' }] }] });
  });

  it('puts them in a new order', async () => {
    const hook = changing();
    await hook.act(({ reorder }) => reorder.mutateAsync(['s2', 's1']));
    expect(hook.listed()).toEqual<unknown>([gym, rent]);
  });
});

describe('useSorting', () => {
  it('sorts by a column, and goes back to its own order', () => {
    const { result } = renderHook(() => useSorting(['order', 'name', 'last'], { key: 'order', order: 'ascend' }));
    const sort = (order: 'descend' | null) => {
      act(() => {
        result.current.onChange({}, {}, { columnKey: 'name', order });
      });
    };
    sort('descend');
    expect(result.current.sorted).toEqual({ key: 'name', order: 'descend' });
    expect([result.current.sortable('name').sortOrder, result.current.sortable('last').sortOrder]).toEqual(['descend', null]);
    sort(null);
    expect(result.current.sorted.key).toBe('order');
  });
});

describe('useUndoSettled', () => {
  it('forgets what was settled by hand', async () => {
    const hook = runHook(() => useUndoSettled('s1'), { routes: { 'DELETE /api/recurring/s1/payments/2026-12-01': ok } });
    const settledByHand = { date: '2026-12-01', dismissed: true };
    hook.queryClient.setQueryData(
      ['recurring'],
      [
        { ...rent, settledByHand },
        { ...gym, settledByHand },
      ],
    );
    await hook.act(({ mutateAsync }) => mutateAsync('2026-12-01'));
    expect(hook.queryClient.getQueryData(['recurring'])).toMatchObject([{ settledByHand: null }, { settledByHand }]);
  });
});

describe('useRuleChanges', () => {
  it('shows each change to the list at once', async () => {
    const hook = runHook(useRuleChanges, {
      routes: { 'PATCH /api/rules/r1': ok, 'DELETE /api/rules/r1': ok, 'PUT /api/rules/order': ok },
    });
    const rules = () => hook.queryClient.getQueryData<Rule[]>(['rules'])?.map(({ id, enabled }) => ({ id, enabled }));
    hook.queryClient.setQueryData(['rules'], [londis, coffee]);
    await hook.act(({ toggle }) => toggle.mutateAsync({ id: 'r1', name: 'Londis', enabled: false }));
    expect(rules()).toEqual([
      { id: 'r1', enabled: false },
      { id: 'r2', enabled: false },
    ]);
    await hook.act(({ reorder }) => reorder.mutateAsync(['r2', 'r1']));
    expect(rules()?.map(({ id }) => id)).toEqual(['r2', 'r1']);
    await hook.act(({ remove }) => {
      remove(londis as never);
    });
    expect(rules()?.map(({ id }) => id)).toEqual(['r2']);
  });
});

describe('useRulesPage', () => {
  it('applies the rules and says what they did', async () => {
    const done = { categorised: 1, linked: 0, renamed: 2, memos: 0 };
    const hook = runHook(useRulesPage, { routes: { 'GET /api/rules': [londis], 'POST /api/rules/apply': done } });
    await waitFor(() => {
      expect(hook.current().rules.data).toHaveLength(1);
    });
    expect(hook.current()).toMatchObject({ accounts: [], categories: [], editing: null });
    await hook.act(({ apply }) => apply.mutateAsync());
    expect(document.body).toHaveTextContent('Categorised 1 transaction and renamed 2');
  });
});
