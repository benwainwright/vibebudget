import { waitFor } from '@testing-library/react';
import {
  SPLIT_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  type Account,
  type Category,
  type CategoryExplanation,
} from '@budget/core';
import { describe, expect, it, vi } from 'vitest';
import { usePairing } from '#src/components/features/home/WaitingForBank/PairPicker/usePairing.ts';
import { usePairPicker } from '#src/components/features/home/WaitingForBank/PairPicker/usePairPicker.ts';
import { useWaitingForBank } from '#src/components/features/home/WaitingForBank/useWaitingForBank.ts';
import { useWhyCategory } from '#src/components/domain/transactions/WhyCategory/useWhyCategory.ts';
import { useReportsPage } from '#src/pages/ReportsPage/useReportsPage.ts';
import { useSpendingTable } from '#src/pages/ReportsPage/SpendingTable/useSpendingTable.ts';
import { account, pendingPayment, transaction } from '#test/support/harness.tsx';
import { runHook } from '#test/support/run-hook.tsx';

const ok = { ok: true };
const typed = transaction({ id: 'typed', amount: -1000 });
const food = {
  id: 'food',
  groupId: 'g1',
  name: 'Food',
  sortOrder: 1,
  hidden: false,
  potId: null,
} as Category;

describe('usePairing', () => {
  const PATH = '/api/transactions/typed';

  it.each([
    { request: `POST ${PATH}/pair`, said: 'Paired with the bank’s transaction', act: 'pair' },
    {
      request: `POST ${PATH}/pair-pending`,
      said: 'It counts once the payment settles',
      act: 'choosePending',
    },
    { request: `POST ${PATH}/keep`, said: '', act: 'keepTyped' },
    { request: `DELETE ${PATH}`, said: '', act: 'removeTyped' },
  ] as const)('stops waiting after $act', async ({ request, said, act }) => {
    const onDone = vi.fn();
    const hook = runHook(() => usePairing('typed', onDone), { routes: { [request]: ok } });
    hook.queryClient.setQueryData(['awaiting'], [typed, transaction()]);
    await hook.act(({ pair, choosePending, keepTyped, removeTyped }) => {
      if (act === 'pair') {
        pair('bank');
      } else if (act === 'choosePending') {
        choosePending(pendingPayment());
      } else {
        (act === 'keepTyped' ? keepTyped : removeTyped)();
      }
    });
    expect(hook.queryClient.getQueryData(['awaiting'])).toMatchObject([{ id: 't1' }]);
    expect(onDone).toHaveBeenCalledTimes(act === 'pair' ? 0 : 1);
    expect(hook.api.requests.map(({ method, path }) => `${method} ${path}`)).toContain(request);
    expect(document.body).toHaveTextContent(said);
  });
});

const picking = (categoryId: string | null) => {
  const onDone = vi.fn();
  const hook = runHook(() => usePairPicker({ typed: { ...typed, categoryId }, onDone }), {
    routes: { 'GET /api/accounts': [account()], 'POST /api/transactions/typed/pair': ok },
  });
  return { hook, onDone };
};

describe('usePairPicker', () => {
  const bank = transaction({ id: 'bank', amount: -1100 });

  it('pairs straight away', async () => {
    const { hook, onDone } = picking('food');
    await waitFor(() => {
      expect(hook.current().accountName('acc-1')).toBe('Current');
    });
    expect(hook.current().accountName('gone')).toBe('');
    await hook.act(({ choose }) => {
      choose(bank);
    });
    expect(onDone).toHaveBeenCalledOnce();
    expect(hook.api.bodies('POST', '/api/transactions/typed/pair')).toEqual([
      { bankTransactionId: 'bank' },
    ]);
  });

  it('opens the form when a split no longer adds up', async () => {
    const { hook } = picking(SPLIT_CATEGORY_ID);
    expect(hook.current().isOtherSplit(typed)).toBe(false);
    await hook.act(({ choose }) => {
      choose(bank);
    });
    expect(hook.address()).toBe('/add?pair=typed&with=bank');
  });
});

describe('useWaitingForBank', () => {
  it('describes each one, and opens and closes it', async () => {
    const hook = runHook(useWaitingForBank, {
      routes: {
        'GET /api/transactions/awaiting': [typed],
        'GET /api/accounts': [account()],
        'GET /api/categories': { groups: [], categories: [food] },
      },
    });
    await waitFor(() => {
      expect(hook.current().list).toHaveLength(1);
      expect(hook.current().describe({ ...typed, categoryId: 'food' })).toEqual({
        category: 'Food',
        account: 'Current',
      });
    });
    expect(
      hook.current().describe({ ...typed, categoryId: SPLIT_CATEGORY_ID, accountId: 'gone' }),
    ).toEqual({
      category: 'Split',
      account: '',
    });
    expect(hook.current().describe(typed).category).toBe('Uncategorised');
    await hook.act(({ open }) => {
      open('typed');
    });
    expect(hook.current().opened).toMatchObject({ id: 'typed' });
    await hook.act(({ close }) => {
      close();
    });
    expect(hook.current().opened).toBeUndefined();
  });
});

describe('useWhyCategory', () => {
  it('names categories, and the account a transfer goes to', async () => {
    const accounts = [account({ id: 'a2', name: 'Savings' }) as Account];
    const why: CategoryExplanation = {
      categoryId: 'food',
      rename: null,
      otherLinkedSchedule: null,
      schedules: [],
      rules: [
        {
          id: 'r1',
          name: 'Eat',
          categoryId: 'food',
          transferAccountId: null,
          outcome: 'sets-category',
        },
        {
          id: 'r2',
          name: 'Save',
          categoryId: TRANSFER_CATEGORY_ID,
          transferAccountId: 'a2',
          outcome: 'earlier-rule',
        },
      ],
      payeeCategoryId: null,
      automaticCategoryId: 'food',
      source: 'rule',
    };
    const hook = runHook(
      () => useWhyCategory({ transaction: typed, categories: [food], accounts }),
      {
        routes: { 'GET /api/transactions/typed/category-explanation': why },
      },
    );
    await waitFor(() => {
      expect(hook.current().shown?.category).toBe('Food');
    });
    expect(hook.current().shown?.reason).toBe('From the rule “Eat”.');
    expect(hook.current().shown?.steps.map(({ label, isDecider }) => [label, isDecider])).toEqual([
      ['Renamed', false],
      ['Scheduled payment', false],
      ['Rule', true],
      ['Last used', false],
    ]);
    expect(hook.current().shown?.steps[2]?.findings.map(({ text }) => text)).toEqual([
      '“Eat” gives Food',
      '“Save” would give Transfer: Savings, but comes later in the list',
    ]);
  });
});

describe('useReportsPage', () => {
  it('sends old links to the forecast on, and keeps the tab in the address', async () => {
    expect(
      runHook(useReportsPage, { path: '/reports?tab=forecast&months=6' }).current().forecast,
    ).toBe('/forecast?months=6');
    const hook = runHook(useReportsPage, { path: '/reports?range=year' });
    expect(hook.current()).toMatchObject({ tab: 'spending', forecast: null });
    await hook.act(({ chooseTab }) => {
      chooseTab('payees');
    });
    expect(hook.address()).toBe('/reports?range=year&tab=payees');
    expect(hook.current().tab).toBe('payees');
  });
});

describe('useSpendingTable', () => {
  const report = {
    months: ['2026-01', '2026-02'],
    rows: [{ categoryId: 'food', amounts: [100, 200], total: 300 }],
    income: [{ categoryId: 'income', amounts: [500, 500], total: 1000 }],
  };

  it('works out what’s left, and opens a month within the dates shown', async () => {
    const hook = runHook(useSpendingTable, {
      path: '/reports?from=2026-01-10&to=2026-02-20',
      routes: {
        'GET /api/reports/spending': report,
        'GET /api/categories': {
          groups: [{ id: 'g1', name: 'Living', sortOrder: 1 }],
          categories: [food],
        },
      },
    });
    expect(hook.current().isAny).toBe(false);
    await waitFor(() => {
      expect(hook.current()).toMatchObject({ isAny: true, spent: [100, 200], left: [400, 300] });
      expect(hook.current().sections[0]?.rows).toHaveLength(1);
    });
    const items = hook.current().sections.flatMap((section) => section.rows);
    const opening = async (month: string | null) => {
      await hook.act(({ drill }) => {
        drill({ kind: 'spending', name: 'Food', items }).open(month);
      });
      return hook.current().opened;
    };
    expect(await opening('2026-01')).toMatchObject({
      from: '2026-01-10',
      to: '2026-01-31',
      categories: [{ id: 'food', name: 'Food' }],
    });
    expect(await opening('2026-02')).toMatchObject({ from: '2026-02-01', to: '2026-02-20' });
    expect(await opening(null)).toMatchObject({ from: '2026-01-10', to: '2026-02-20' });
    await hook.act(({ close }) => {
      close();
    });
    expect(hook.current().opened).toBeNull();
  });
});
