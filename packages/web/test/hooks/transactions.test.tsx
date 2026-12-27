import { act, renderHook, waitFor } from '@testing-library/react';
import { SPLIT_CATEGORY_ID, TRANSFER_CATEGORY_ID, TRANSFER_PAYEE, type Transaction } from '@budget/core';
import { describe, expect, it, vi } from 'vitest';
import type { RowContext } from '#src/components/domain/transactions/TransactionRow/row-context.ts';
import { useSplitEditor } from '#src/components/domain/transactions/SplitEditor/useSplitEditor.ts';
import { useTransfersRow } from '#src/components/features/transactions/TransfersRow/useTransfersRow.ts';
import { useBulk } from '#src/pages/TransactionsPage/BulkActions/useBulk.ts';
import { useBulkActions } from '#src/pages/TransactionsPage/BulkActions/useBulkActions.ts';
import { useBulkEditForm } from '#src/pages/TransactionsPage/BulkActions/BulkEditForm/useBulkEditForm.ts';
import { useBulkFields } from '#src/pages/TransactionsPage/BulkActions/BulkEditForm/useBulkFields.ts';
import { useCategorise, useSplit } from '#src/components/domain/transactions/TransactionRow/useSettledActions.ts';
import { useCategorisePending } from '#src/components/domain/transactions/TransactionRow/usePendingActions.ts';
import { useCollapseTransfers } from '#src/components/features/transactions/TransfersRow/useCollapseTransfers.ts';
import { useEditTransactionForm } from '#src/components/domain/transactions/EditTransactionForm/useEditTransactionForm.ts';
import { useOpenDays } from '#src/pages/TransactionsPage/useOpenDays.ts';
import { usePendingForm } from '#src/components/features/home/RecentTransactions/PendingForm/usePendingForm.ts';
import { usePicked } from '#src/pages/TransactionsPage/usePicked.ts';
import type { DialogChoice } from '#src/components/domain/transactions/TransactionDialog/TransactionDialog.tsx';
import { useRecentTransactions } from '#src/components/features/home/RecentTransactions/useRecentTransactions.ts';
import { useRemoveTransaction } from '#src/components/domain/transactions/TransactionRow/useSettledActions.ts';
import { useRowContext } from '#src/pages/TransactionsPage/useRowContext.ts';
import { useSaveTransaction } from '#src/components/domain/transactions/EditTransactionForm/useSaveTransaction.ts';
import { useSettlePending } from '#src/components/domain/transactions/TransactionRow/usePendingActions.ts';
import { useShownAccount } from '#src/pages/TransactionsPage/useShownAccount.ts';
import { useFetchedRows } from '#src/pages/TransactionsPage/useFetchedRows.ts';
import { useShownEntries } from '#src/pages/TransactionsPage/useShownEntries.ts';
import { useTransactionActions } from '#src/components/domain/transactions/TransactionRow/useTransactionActions.ts';
import { useTransactionFields } from '#src/components/domain/transactions/EditTransactionForm/useTransactionFields.ts';
import { useTransactionList } from '#src/pages/TransactionsPage/useTransactionList.ts';
import { useTransactionNames } from '#src/pages/TransactionsPage/useTransactionNames.ts';
import { useTransactionSearch } from '#src/pages/TransactionsPage/useTransactionSearch.ts';
import { useTransactionsHeader } from '#src/pages/TransactionsPage/TransactionsHeader/useTransactionsHeader.ts';
import { useTransactionsPage } from '#src/pages/TransactionsPage/useTransactionsPage.ts';
import { withBulkChanges } from '#src/pages/TransactionsPage/BulkActions/BulkEditForm/with-bulk-changes.ts';
import { TRANSACTION_LISTS } from '#src/cache/transaction-lists.ts';
import { KEEP } from '#src/pages/TransactionsPage/BulkActions/BulkEditForm/bulk-choices.ts';
import { account, page, pendingPayment, transaction } from '#test/support/harness.tsx';
import { runHook, submitted } from '#test/support/run-hook.tsx';

function contextWith(picked: string[]) {
  const onPick = vi.fn();
  const context = { picked: new Set(picked), accountName: new Map([['savings', 'Savings']]), onPick } as unknown as RowContext;
  return { context, onPick };
}

describe('useSplitEditor', () => {
  it('keeps the parts of money coming in positive', () => {
    const onSave = vi.fn();
    const { result } = renderHook(() => useSplitEditor({ transaction: transaction({ amount: 1000 }), onSave }));
    act(() => {
      result.current.setParts([
        { choice: 'food', amount: '6.00', payee: ' Ann ' },
        { choice: 'fun', amount: '', payee: '' },
      ]);
    });
    act(() => {
      result.current.submit(submitted());
    });
    expect(onSave).toHaveBeenCalledWith([
      { categoryId: 'food', transferAccountId: null, amount: 600, payee: 'Ann' },
      { categoryId: 'fun', transferAccountId: null, amount: 400, payee: '' },
    ]);
  });

  it('says what’s missing once it’s tried', () => {
    const onSave = vi.fn();
    const { result } = renderHook(() => useSplitEditor({ transaction: transaction({ amount: -1000 }), onSave }));
    expect(result.current.problems).toEqual([]);
    act(() => {
      result.current.submit(submitted());
    });
    expect(result.current.problems[0]).toEqual({ category: 'Choose a category', amount: 'Enter an amount, like 12.50' });
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe('useTransfersRow', () => {
  const transfers = [
    transaction({ id: 'one', amount: -500, transferAccountId: 'savings' }),
    transaction({ id: 'two', amount: 200, transferAccountId: null }),
    transaction({ id: 'three', amount: 100, transferAccountId: 'gone' }),
  ];

  it('totals the transfers', () => {
    const { context } = contextWith(['one']);
    const { result } = renderHook(() => useTransfersRow({ transfers, context }));
    expect(result.current).toMatchObject({ label: '3 transfers', total: -200, chosen: 1, isAllChosen: false });
  });

  it('chooses them all, then none', () => {
    const some = contextWith(['one']);
    renderHook(() => useTransfersRow({ transfers, context: some.context })).result.current.toggleAll();
    expect(some.onPick.mock.calls).toEqual([
      ['one', { isOn: true }],
      ['two', { isOn: true }],
      ['three', { isOn: true }],
    ]);
    const all = contextWith(['one', 'two', 'three']);
    renderHook(() => useTransfersRow({ transfers, context: all.context })).result.current.toggleAll();
    expect(all.onPick).toHaveBeenCalledWith('two', { isOn: false });
  });
});

const ok = { ok: true };
const LIST = ['transactions', 'list', {}];
type Runner = Pick<ReturnType<typeof runHook>, 'queryClient'>;
const keepList = ({ queryClient }: Runner, ...items: Transaction[]) => {
  queryClient.setQueryData(LIST, { pages: [{ items, nextCursor: null }], pageParams: [null] });
};
const listed = ({ queryClient }: Runner) =>
  queryClient.getQueryData<{ pages: { items: Transaction[] }[] }>(LIST)?.pages.flatMap(({ items }) => items);
const [first, second] = [transaction(), transaction({ id: 't2' })];
const settlement = '/api/pending/acc-1/p1';

describe('useCategorise', () => {
  it('shows the category on that transaction at once', async () => {
    const hook = runHook(useCategorise, { routes: { 'PATCH /api/transactions/t1': ok } });
    keepList(hook, first, second);
    await hook.act(({ mutateAsync }) => mutateAsync({ id: 't1', categoryId: 'food', transferAccountId: null }));
    expect(listed(hook)).toMatchObject([{ categoryId: 'food' }, { categoryId: null }]);
  });
});

describe('useSplit', () => {
  it('shows it as split, or uncategorised once there are no parts', async () => {
    const hook = runHook(useSplit, { routes: { 'PUT /api/transactions/t1/splits': ok } });
    keepList(hook, first, second);
    const splits = [{ categoryId: 'food', transferAccountId: null, amount: -450, payee: '' }] as Transaction['splits'];
    await hook.act(({ mutateAsync }) => mutateAsync({ id: 't1', splits }));
    expect(listed(hook)).toMatchObject([{ categoryId: SPLIT_CATEGORY_ID, splits }, { splits: [] }]);
    await hook.act(({ mutateAsync }) => mutateAsync({ id: 't1', splits: [] }));
    expect(listed(hook)).toMatchObject([{ categoryId: null }, {}]);
  });
});

describe('useRemoveTransaction', () => {
  it('drops the transaction and gives its amount back to the account', async () => {
    const hook = runHook(useRemoveTransaction, { routes: { 'DELETE /api/transactions/t1': ok } });
    keepList(hook, first, second);
    hook.queryClient.setQueryData(['accounts'], [account()]);
    await hook.act(({ mutateAsync }) => mutateAsync(first));
    expect(listed(hook)?.map(({ id }) => id)).toEqual(['t2']);
    expect(hook.queryClient.getQueryData(['accounts'])).toMatchObject([{ balance: 10_450 }]);
  });
});

describe('useCategorisePending', () => {
  it('shows the category on that payment alone', async () => {
    const hook = runHook(useCategorisePending, { routes: { [`PUT ${settlement}`]: ok } });
    hook.queryClient.setQueryData(['pending', 'all'], [pendingPayment(), pendingPayment({ importId: 'p2' })]);
    await hook.act(({ mutateAsync }) => mutateAsync({ payment: pendingPayment(), categoryId: 'food', transferAccountId: null }));
    expect(hook.queryClient.getQueryData(['pending', 'all'])).toMatchObject([{ categoryId: 'food' }, { categoryId: null }]);
  });
});

describe('useSettlePending', () => {
  it('takes the payment off the pending list', async () => {
    const hook = runHook(useSettlePending, { routes: { [`POST ${settlement}/settle`]: ok } });
    hook.queryClient.setQueryData(['pending', 'all'], [pendingPayment(), pendingPayment({ importId: 'p2' })]);
    await hook.act(({ mutateAsync }) => mutateAsync(pendingPayment()));
    expect(hook.queryClient.getQueryData(['pending', 'all'])).toMatchObject([{ importId: 'p2' }]);
  });
});

describe('useTransactionActions', () => {
  it('sends each action where it belongs', async () => {
    const hook = runHook(useTransactionActions, {
      routes: { 'PATCH /api/transactions/t1': ok, 'PUT /api/transactions/t1/splits': ok, [`PUT ${settlement}`]: ok },
    });
    const choice = { categoryId: 'food', transferAccountId: null };
    await hook.act(({ categorise, split, categorisePending }) => {
      categorise('t1', choice);
      split('t1', []);
      categorisePending(pendingPayment(), choice);
    });
    expect(hook.api.bodies('PATCH', '/api/transactions/t1')).toEqual([choice]);
    expect(hook.api.bodies('PUT', '/api/transactions/t1/splits')).toEqual([{ splits: [] }]);
    expect(hook.api.bodies('PUT', settlement)).toEqual([choice]);
  });
});

describe('useCollapseTransfers', () => {
  it('collapses them until told not to, and remembers', () => {
    const { result } = renderHook(useCollapseTransfers);
    expect(result.current[0]).toBe(true);
    act(() => {
      result.current[1](false);
    });
    expect(result.current[0]).toBe(false);
    expect(renderHook(useCollapseTransfers).result.current[0]).toBe(false);
    act(() => {
      result.current[1](true);
    });
    expect(renderHook(useCollapseTransfers).result.current[0]).toBe(true);
  });
});

describe('usePendingForm', () => {
  it('saves only a new choice', () => {
    const [categorisePending, onDone] = [vi.fn(), vi.fn()];
    const { result } = renderHook(() => usePendingForm({ payment: pendingPayment(), actions: { categorisePending } as never, onDone }));
    result.current.submit(submitted());
    expect(categorisePending).not.toHaveBeenCalled();
    act(() => {
      result.current.setChoice('food');
    });
    result.current.submit(submitted());
    expect(categorisePending).toHaveBeenCalledWith(pendingPayment(), { categoryId: 'food', transferAccountId: null });
    expect(onDone).toHaveBeenCalledTimes(2);
  });
});

describe('useRecentTransactions', () => {
  it('starts with nothing open', async () => {
    const hook = runHook(useRecentTransactions, { routes: { 'GET /api/accounts': [account()] } });
    expect(hook.current()).toMatchObject({ dialog: null, pending: null });
    await waitFor(() => {
      expect(hook.current().accounts).toHaveLength(1);
    });
    await hook.act(({ setPending }) => {
      setPending(pendingPayment());
    });
    expect(hook.current().pending).toMatchObject({ importId: 'p1' });
  });

  it('opens and closes the dialog', async () => {
    const hook = runHook(useRecentTransactions);
    const choice = { kind: 'edit', transaction: transaction() } as unknown as DialogChoice;
    await hook.act(({ setDialog }) => {
      setDialog(choice);
    });
    expect(hook.current().dialog).toBe(choice);
    await hook.act(({ closeDialog }) => {
      closeDialog();
    });
    expect(hook.current().dialog).toBeNull();
  });
});

const fields = (changes: Partial<Transaction>) => renderHook(() => useTransactionFields(transaction(changes))).result.current;

describe('useTransactionFields', () => {
  it('starts from the transaction', () => {
    expect(fields({})).toMatchObject({ payee: 'Cafe', direction: 'outflow', amount: '4.50' });
    expect(fields({ amount: 1200 })).toMatchObject({ direction: 'inflow', amount: '12.00' });
  });
});

describe('useEditTransactionForm', () => {
  it('refuses an amount it can’t read, then saves', async () => {
    const onDone = vi.fn();
    const hook = runHook(() => useEditTransactionForm({ transaction: first, accounts: [], onDone }), {
      routes: { 'PATCH /api/transactions/t1': ok },
    });
    expect(hook.current()).toMatchObject({ isSplit: false, isTransfer: false, other: undefined });
    for (const amount of ['lots', '6']) {
      await hook.act(({ setAmount }) => {
        setAmount(amount);
      });
      await hook.act(({ submit }) => {
        submit(submitted());
      });
    }
    expect(onDone).toHaveBeenCalledOnce();
    expect(hook.api.bodies('PATCH', '/api/transactions/t1')).toMatchObject([{ amount: -600 }]);
  });
});

describe('useSaveTransaction', () => {
  it('shows the change, and moves the account’s balance by the difference', async () => {
    const hook = runHook(() => useSaveTransaction(first), { routes: { 'PATCH /api/transactions/t1': ok } });
    keepList(hook, first, second);
    hook.queryClient.setQueryData(['accounts'], [account()]);
    await hook.act(({ mutateAsync }) => mutateAsync({ date: '2026-12-04', memo: '', note: 'cake', tags: [], amount: -500 }));
    expect(listed(hook)).toMatchObject([{ note: 'cake', amount: -500 }, { note: '' }]);
    expect(hook.queryClient.getQueryData(['accounts'])).toMatchObject([{ balance: 9950 }]);
  });
});

describe('useBulk', () => {
  it('says what was changed, and why some weren’t', async () => {
    const update = vi.fn();
    const skipped = [{ reason: 'Splits stay split.' }, { reason: 'Splits stay split.' }];
    const mutationFunction = () => Promise.resolve({ changed: 1, skipped } as never);
    const hook = runHook(() => useBulk({ mutationFn: mutationFunction, done: 'Changed', kept: () => ({ label: 'Change' }), update }));
    await hook.act(({ mutateAsync }) => mutateAsync(null));
    expect(update).toHaveBeenCalledWith(hook.queryClient, null);
    expect(document.body).toHaveTextContent('Changed 1 transaction; left 2 as they were: Splits stay split.');
  });
});

describe('useBulkActions', () => {
  it('opens and closes the editor, and deletes', async () => {
    const [removed, kept] = [transaction({ amount: -1000 }), transaction({ id: 't2' })];
    const hook = runHook(useBulkActions, {
      routes: { 'POST /api/transactions/bulk-delete': { changed: 1, skipped: [] } },
    });
    const list = [...TRANSACTION_LISTS, {}];
    hook.queryClient.setQueryData(list, { pages: [{ items: [removed, kept], nextCursor: null }], pageParams: [null] });
    hook.queryClient.setQueryData(['accounts'], [account({ id: removed.accountId, balance: 5000 })]);
    await hook.act(({ openEditor }) => {
      openEditor();
    });
    expect(hook.current().editing).toBe(true);
    await hook.act(({ closeEditor, remove }) => {
      closeEditor();
      return remove.mutateAsync([removed]);
    });
    expect(hook.current().editing).toBe(false);
    expect(hook.api.bodies('POST', '/api/transactions/bulk-delete')).toEqual([{ ids: [removed.id] }]);
    expect(hook.queryClient.getQueryData(list)).toMatchObject({ pages: [{ items: [{ id: 't2' }] }] });
    expect(hook.queryClient.getQueryData(['accounts'])).toMatchObject([{ balance: 6000 }]);
  });
});

describe('useBulkFields', () => {
  it('starts by changing nothing', () => {
    expect(renderHook(useBulkFields).result.current).toMatchObject({ category: KEEP, payee: '', tagsToAdd: [], tagsToRemove: [] });
  });
});

describe('useBulkEditForm', () => {
  it('sends only what’s to change', async () => {
    const selected = [transaction({ tags: ['pub', 'fun'] }), transaction({ id: 't2', tags: ['fun'] })];
    const onDone = vi.fn();
    const hook = runHook(() => useBulkEditForm({ selected, onDone }), {
      routes: { 'POST /api/transactions/bulk': { changed: 2, skipped: [] } },
    });
    await hook.act(({ submit }) => {
      submit(submitted());
    });
    expect(hook.current()).toMatchObject({ problem: 'Fill in what to change', theirTags: ['fun', 'pub'] });
    expect(onDone).not.toHaveBeenCalled();
    hook.queryClient.setQueryData(['dashboard'], { recent: [pendingPayment(), selected[0]] });
    await hook.act(({ setPayee }) => {
      setPayee(' Cafe ');
    });
    expect(hook.current().problem).toBeUndefined();
    await hook.act(({ submit }) => {
      submit(submitted());
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect(hook.api.bodies('POST', '/api/transactions/bulk')).toEqual([{ ids: ['t1', 't2'], payee: 'Cafe' }]);
    expect(hook.queryClient.getQueryData(['dashboard'])).toMatchObject({ recent: [pendingPayment(), { id: 't1', payee: 'Cafe' }] });
  });
});

describe('withBulkChanges', () => {
  const row = transaction({ payee: 'Shop', tags: ['pub', 'fun'] });

  it('leaves the others alone', () => {
    expect(withBulkChanges(row, { ids: ['another'], payee: 'Cafe' })).toBe(row);
  });

  it('changes only what’s asked', () => {
    expect(withBulkChanges(row, { ids: [row.id], payee: 'Cafe' })).toEqual({ ...row, payee: 'Cafe' });
    expect(withBulkChanges(row, { ids: [row.id], addTags: ['new', 'fun'], removeTags: ['pub'] })).toEqual({ ...row, tags: ['fun', 'new'] });
  });

  it('names a transfer as one', () => {
    const changes = { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: 'savings' };
    expect(withBulkChanges(row, { ids: [row.id], ...changes })).toMatchObject({ ...changes, payee: TRANSFER_PAYEE });
  });
});

describe('useTransactionsHeader', () => {
  it('adds to the account shown, once there are accounts', async () => {
    const hook = runHook(() => useTransactionsHeader(useShownAccount(undefined)), {
      path: '/transactions?accountId=acc-1',
      routes: { 'GET /api/accounts': [account()] },
    });
    expect(hook.current().canAdd).toBe(false);
    await waitFor(() => {
      expect(hook.current().canAdd).toBe(true);
    });
    await hook.act(({ add }) => {
      add();
    });
    expect(hook.address()).toContain('/add?account=acc-1');
  });
});

describe('useRowContext in a named account', () => {
  it('keeps the account when a row starts a new search', async () => {
    const hook = runHook(() => useTransactionsPage(undefined), {
      path: '/transactions?accountId=acc-1&q=account%20%3D%20all',
      routes: { 'GET /api/accounts': [account()], 'GET /api/transactions': page([first, second]) },
    });
    await waitFor(() => {
      expect(hook.current().rows).toHaveLength(2);
    });
    await hook.act(({ context }) => {
      context.onTag('fun');
    });
    expect(hook.current().queryText).toBe('account = all and tag = fun');
    await hook.act(({ context }) => {
      context.onPayee('Cafe');
    });
    expect(hook.current().queryText).toBe('account = all and payee = Cafe');
  });
});

describe('useOpenDays', () => {
  it('opens a day, and closes it again', () => {
    const { result } = renderHook(useOpenDays);
    for (const date of ['2026-12-01', '2026-12-02', '2026-12-01']) {
      act(() => {
        result.current.toggleDay(date);
      });
    }
    expect([...result.current.openDays]).toEqual(['2026-12-02']);
  });
});

describe('usePicked', () => {
  it('picks, unpicks and clears', () => {
    const { result } = renderHook(usePicked);
    act(() => {
      result.current.pick(['t1', 't2'], true);
      result.current.pick(['t1'], false);
    });
    expect([...result.current.picked]).toEqual(['t2']);
    act(() => {
      result.current.pickNone();
    });
    expect(result.current.picked.size).toBe(0);
  });
});

describe('useRowContext', () => {
  it('searches for a payee or tag, but not for the search already made', () => {
    const [search, onPick] = [vi.fn(), vi.fn()];
    const known = {
      accounts: [],
      groups: [],
      categories: [],
      names: { accounts: new Map(), categories: new Map(), schedules: new Map(), payeeTags: new Map() },
    };
    const list = { queryText: 'payee = Cafe', search };
    const row = runHook(() =>
      useRowContext({
        accountId: undefined,
        accountClause: '',
        isReady: true,
        known,
        list,
        picked: new Set(),
        onPick,
        layout: 'table',
        hasMouse: true,
        hidden: ['memo'],
        hasBalance: false,
        onDialog: vi.fn(),
        onMenu: vi.fn(),
      }),
    ).current();
    expect(row.columns).toEqual(['date', 'account', 'payee', 'category', 'note', 'amount']);
    row.onPayee('Cafe');
    expect(search).not.toHaveBeenCalled();
    row.onPayee('Pub');
    row.onTag('fun');
    expect(search.mock.calls).toEqual([['payee = Pub'], ['tag = fun']]);
    row.onPick('t1', { isOn: true });
    expect(onPick).toHaveBeenCalledWith('t1', { isOn: true });
  });
});

describe('useShownAccount', () => {
  const routes = { 'GET /api/accounts': [account({ id: 'shut', closed: true }), account(), account({ id: 'a2' })] };

  it('goes to the first open account', async () => {
    const hook = runHook(() => useShownAccount(undefined), { path: '/transactions', routes });
    expect(hook.current().isReady).toBe(false);
    await waitFor(() => {
      expect(hook.address()).toBe('/transactions?accountId=acc-1');
    });
    expect(hook.current()).toMatchObject({ isReady: true, account: { id: 'acc-1' } });
  });

  it.each([
    { path: '/transactions?accountId=all', pot: undefined, accountId: undefined },
    { path: '/transactions?accountId=a2', pot: undefined, accountId: 'a2' },
    { path: '/pots/acc-1/p1', pot: 'pot', accountId: 'pot' },
  ])('stays at $path', async ({ path, pot, accountId }) => {
    const hook = runHook(() => useShownAccount(pot), { path, routes });
    await waitFor(() => {
      expect(hook.current().accounts.data).toBeDefined();
    });
    expect(hook.current()).toMatchObject({ accountId, isReady: true });
    expect(hook.address()).toBe(path);
  });

  it.each([
    { query: 'account = all', pot: undefined, accountId: undefined, clause: 'account = all' },
    { query: 'account = all', pot: 'pot', accountId: undefined, clause: 'account = all' },
    { query: 'account = joint and payee = Cafe', pot: undefined, accountId: 'a2', clause: 'account = Joint' },
    { query: 'account = Joint', pot: 'pot', accountId: 'a2', clause: 'account = Joint' },
    { query: 'account != Joint', pot: undefined, accountId: undefined, clause: 'account = all' },
    { query: 'payee = Cafe', pot: undefined, accountId: 'acc-1', clause: '' },
    { query: 'payee = Cafe', pot: 'pot', accountId: 'pot', clause: '' },
  ])('follows “$query” from $pot', async ({ query, pot, accountId, clause }) => {
    const known = { 'GET /api/accounts': [account(), account({ id: 'a2', name: 'Joint' })] };
    const path = `/transactions?accountId=acc-1&q=${encodeURIComponent(query)}`;
    const hook = runHook(() => useShownAccount(pot), { path, routes: known });
    await waitFor(() => {
      expect(hook.current().accounts.data).toBeDefined();
    });
    expect(hook.current()).toMatchObject({ isReady: true, accountId, scope: { clause } });
  });

  it('waits for the accounts when the search names one', async () => {
    const hook = runHook(() => useShownAccount(undefined), { path: '/transactions?q=account%20%3D%20Current', routes });
    expect(hook.current().isReady).toBe(false);
    await waitFor(() => {
      expect(hook.current().isReady).toBe(true);
    });
  });
});

const transferRows = [
  transaction({ id: 'one', transferAccountId: 'savings', categoryId: TRANSFER_CATEGORY_ID }),
  transaction({ id: 'two', transferAccountId: 'savings', categoryId: TRANSFER_CATEGORY_ID }),
];

const showing = (queryText: string) =>
  renderHook(() => useShownEntries({ rows: transferRows, sort: 'date', order: 'desc', queryText })).result.current;

describe('useShownEntries', () => {
  it('collapses a day’s transfers, but not among search results', () => {
    expect(showing('')).toMatchObject({ canCollapse: true, shownEntries: [{ kind: 'transfers' }], isMoreDrawable: false });
    expect(showing('').shownRows).toHaveLength(2);
    expect(showing('payee = Cafe')).toMatchObject({ canCollapse: false, shownEntries: [{ kind: 'transaction' }, { kind: 'transaction' }] });
  });
});

describe('useTransactionNames', () => {
  it('names accounts, schedules and categories, including the app’s own', async () => {
    const hook = runHook(useTransactionNames, {
      routes: {
        'GET /api/accounts': [account()],
        'GET /api/categories': { groups: [], categories: [{ id: 'food', name: 'Food' }] },
        'GET /api/recurring': [{ id: 's1', name: 'Rent' }],
        'GET /api/payees': [{ name: 'Cafe', tags: ['treats'] }],
      },
    });
    await waitFor(() => {
      const { accounts, categories, schedules, payeeTags } = hook.current().names;
      expect([accounts.get('acc-1'), categories.get('food'), schedules.get('s1'), payeeTags.get('Cafe')]).toEqual([
        'Current',
        'Food',
        'Rent',
        ['treats'],
      ]);
    });
    expect(hook.current().names.categories.get(TRANSFER_CATEGORY_ID)).toBe('Transfer');
  });
});

describe('useTransactionSearch', () => {
  it('keeps the search and its order in the address', async () => {
    const hook = runHook(useTransactionSearch, { path: '/transactions?accountId=a1&sort=amount&order=asc' });
    expect(hook.current()).toMatchObject({ queryText: '', sort: 'amount', order: 'asc' });
    await hook.act(({ sortBy }) => {
      sortBy('payee');
    });
    expect(hook.current().sort).toBe('payee');
    await hook.act(({ search }) => {
      search('payee = Cafe');
    });
    expect(hook.current().queryText).toBe('payee = Cafe');
    await hook.act(({ search }) => {
      search('', true);
    });
    expect(hook.address()).toBe('/transactions?accountId=a1');
  });
});

describe('useFetchedRows', () => {
  it('waits for the pending payments, so that they never push the rows down', async () => {
    const answer = Promise.withResolvers<unknown>();
    const search = { queryText: '', sort: 'date', order: 'desc' } as const;
    const hook = runHook(() => useFetchedRows({ shown: { accountId: 'acc-1', isReady: true }, list: search }), {
      routes: { 'GET /api/pending': () => answer.promise, 'GET /api/transactions': page([first, second]) },
    });
    await waitFor(() => {
      expect(hook.current().transactions.isSuccess).toBe(true);
    });
    expect(hook.current()).toMatchObject({ isLoading: true, rows: [], payments: [] });
    answer.resolve([pendingPayment()]);
    await waitFor(() => {
      expect(hook.current().isLoading).toBe(false);
    });
    expect([hook.current().rows.length, hook.current().payments.length]).toEqual([2, 1]);
  });

  it('waits for the payees, so that their tags are there from the start', async () => {
    const answer = Promise.withResolvers<unknown>();
    const search = { queryText: '', sort: 'date', order: 'desc' } as const;
    const hook = runHook(() => useFetchedRows({ shown: { accountId: 'acc-1', isReady: true }, list: search }), {
      routes: { 'GET /api/payees': () => answer.promise, 'GET /api/pending': [], 'GET /api/transactions': page([first, second]) },
    });
    await waitFor(() => {
      expect(hook.current().transactions.isSuccess).toBe(true);
    });
    expect(hook.current()).toMatchObject({ isLoading: true, rows: [] });
    answer.resolve([]);
    await waitFor(() => {
      expect(hook.current().rows).toHaveLength(2);
    });
  });
});

describe('useTransactionList', () => {
  it('draws what it has before fetching more', async () => {
    const items = Array.from({ length: 30 }, (_item, index) => transaction({ id: `t${String(index)}` }));
    const hook = runHook(
      () => {
        const [shown, list, known] = [useShownAccount(undefined), useTransactionSearch(), useTransactionNames()];
        return useTransactionList({ shown, list, known });
      },
      {
        path: '/transactions?accountId=acc-1',
        routes: { 'GET /api/accounts': [account()], 'GET /api/pending': [pendingPayment()], 'GET /api/transactions': page(items, 'more') },
      },
    );
    await waitFor(() => {
      expect(hook.current().rows).toHaveLength(30);
    });
    expect(hook.current().shownRows).toHaveLength(25);
    await waitFor(() => {
      expect(hook.current().pendingRows).toHaveLength(1);
    });
    const fetched = () => hook.api.sent('GET', '/api/transactions').length;
    await hook.act(({ drawMore }) => {
      drawMore();
    });
    expect([hook.current().shownRows.length, fetched()]).toEqual([30, 1]);
    await hook.act(({ drawMore }) => {
      drawMore();
    });
    expect(fetched()).toBe(2);
  });
});

describe('useTransactionsPage', () => {
  it('shows balances for one account in date order, and gives the rows picked', async () => {
    const hook = runHook(() => useTransactionsPage(undefined), {
      path: '/transactions?accountId=acc-1',
      routes: { 'GET /api/accounts': [account()], 'GET /api/transactions': page([first, second]) },
    });
    await waitFor(() => {
      expect(hook.current().rows).toHaveLength(2);
    });
    expect(hook.current().context.columns).toContain('balance');
    await hook.act(({ context }) => {
      context.onPick('t2', { isOn: true });
    });
    expect(hook.current().selected.map(({ id }) => id)).toEqual(['t2']);
    await hook.act(({ sortBy }) => {
      sortBy('payee');
    });
    await waitFor(() => {
      expect(hook.current().context.columns).not.toContain('balance');
    });
  });
});
