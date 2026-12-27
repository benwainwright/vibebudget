import { formatDate } from '#src/lib/format.ts';
import type { ExpectedPayment, PendingTransaction, RecurringSummary, ToCategorise } from '@budget/core';
import { act } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useCategoryEdits } from '#src/budget/useCategoryEdits.ts';
import { useLineEdits } from '#src/budget/useLineEdits.ts';
import { useMoveMoney } from '#src/budget/useMoveMoney.ts';
import { TRANSACTION_LISTS } from '#src/cache/transaction-lists.ts';
import { useSaveChange } from '#src/components/domain/payments/ChangePayment/ChangeForm/useSaveChange.ts';
import { useSaveTransaction } from '#src/components/domain/transactions/EditTransactionForm/useSaveTransaction.ts';
import { useSettlePayment } from '#src/components/domain/payments/OverduePayment/Settle/useSettlePayment.ts';
import { useSaveRecurring } from '#src/components/domain/payments/RecurringForm/useSaveRecurring.ts';
import { useSaveRule } from '#src/components/domain/rules/RuleForm/useSaveRule.ts';
import { useScheduleSuggestions } from '#src/components/domain/payments/ScheduleSuggestions/useScheduleSuggestions.ts';
import { useCategorisePending, useSettlePending } from '#src/components/domain/transactions/TransactionRow/usePendingActions.ts';
import { useCategorise, useRemoveTransaction, useSplit } from '#src/components/domain/transactions/TransactionRow/useSettledActions.ts';
import { usePairing } from '#src/components/features/home/WaitingForBank/PairPicker/usePairing.ts';
import { keptChanges } from '#src/offline/kept-changes.ts';
import { useCategorise as useCategoriseNext } from '#src/pages/CategorisePage/useCategorise.ts';
import { useSaveEntry } from '#src/pages/AddTransactionPage/HandEntryForm/useSaveEntry.ts';
import { useDashboardPage } from '#src/pages/DashboardPage/useDashboardPage.ts';
import { useRemoveScenario } from '#src/pages/ForecastPage/ScenarioPanel/ScenarioEditor/useRemoveScenario.ts';
import { usePayeeTags } from '#src/components/domain/payees/PayeeTags/usePayeeTags.ts';
import { useSimilarPayees } from '#src/pages/PayeesPage/SimilarPayees/useSimilarPayees.ts';
import { useScheduleChanges } from '#src/pages/RecurringPage/useScheduleChanges.ts';
import { useUndoSettled } from '#src/pages/RecurringPage/useUndoSettled.ts';
import { useRuleChanges } from '#src/pages/RulesPage/useRuleChanges.ts';
import { useNotificationChoices } from '#src/pages/settings/NotificationsPage/NotificationChoices/useNotificationChoices.ts';
import { useBulkActions } from '#src/pages/TransactionsPage/BulkActions/useBulkActions.ts';
import { useBulkEditForm } from '#src/pages/TransactionsPage/BulkActions/BulkEditForm/useBulkEditForm.ts';
import { budget } from '#test/support/budget-page.tsx';
import { account, pendingPayment, transaction } from '#test/support/harness.tsx';
import { goOffline, signInAs } from '#test/support/offline.ts';
import { runHook, submitted } from '#test/support/run-hook.tsx';

const month = '2026-12';
const cafe = transaction();
const typed = transaction({ id: 'typed', payee: 'Pub' });
const card: PendingTransaction = pendingPayment();
const series = { id: 's1', name: 'Rent', query: 'payee = Rent' } as RecurringSummary;
const payment = { recurringId: 's1', name: 'Rent', date: '2026-12-28', due: '2026-12-28', usual: { amount: -5 } } as ExpectedPayment;
const rule = { name: 'Coffee', enabled: true } as never;
const toDo = { key: 't1', accountId: 'acc-1', importId: null, payee: 'Cafe', date: '2026-12-03', amount: -450 } as ToCategorise;
const entry = {
  id: 'optimistic-1',
  accountId: 'acc-1',
  date: '2026-12-03',
  payee: ' Kiosk ',
  note: '',
  tags: [],
  direction: 'outflow' as const,
};
const none = { categoryId: null, transferAccountId: null };

const known = {
  categories: [
    { id: 'food', groupId: 'g1', name: 'Groceries', sortOrder: 1, hidden: false, potId: null },
    { id: 'fun', groupId: 'g1', name: 'Fun', sortOrder: 2, hidden: false, potId: null },
  ],
  groups: [{ id: 'g1', name: 'Everyday', sortOrder: 1, potId: null }],
};

async function keptAfter<Value>(useIt: () => Value, change: (value: Value) => unknown) {
  signInAs('ben');
  const hook = runHook(useIt);
  act(goOffline);
  hook.queryClient.setQueryData(['categories'], known);
  hook.queryClient.setQueryData(['budget', month], budget());
  hook.queryClient.setQueryData(['accounts'], [account()]);
  hook.queryClient.setQueryData(['auto-budget-runs'], { runs: [], unseen: 0 });
  hook.queryClient.setQueryData(['notification-settings'], {});
  hook.queryClient.setQueryData([...TRANSACTION_LISTS, {}], { pages: [{ items: [cafe, typed], nextCursor: null }], pageParams: [null] });
  await hook.act(change);
  expect(hook.api.requests.filter(({ method }) => method !== 'GET')).toEqual([]);
  return keptChanges.all();
}

const labelOf =
  <Value,>(useIt: () => Value, change: (value: Value) => unknown) =>
  async () => {
    const changes = await keptAfter(useIt, change);
    return changes.map(({ label }) => label);
  };

const useLines = () => useLineEdits(month);

function useBulkRename() {
  const form = useBulkEditForm({ selected: [cafe, typed], onDone: () => undefined });
  if (form.payee === '') {
    form.setPayee('Tea room');
  }
  return form;
}

const NAMED: [string, () => Promise<string[]>][] = [
  [
    'Assign £12.00 to Groceries in December 2026',
    labelOf(useLines, ({ assign }) => {
      assign.mutate({ categoryId: 'food', amount: 1200 });
    }),
  ],
  [
    'Set the target for Groceries in December 2026',
    labelOf(useLines, ({ setTarget }) => {
      setTarget.mutate({ categoryId: 'food', rule: { amount: 1 } as never });
    }),
  ],
  [
    'Delete the target for Groceries in December 2026',
    labelOf(useLines, ({ setTarget }) => {
      setTarget.mutate({ categoryId: 'food', rule: null });
    }),
  ],
  [
    'Reset the target for Groceries in December 2026',
    labelOf(useLines, ({ resetTarget }) => {
      resetTarget.mutate({ categoryId: 'food', before: { amount: 1 } as never });
    }),
  ],
  [
    'Snooze the target for Groceries in December 2026',
    labelOf(useLines, ({ snooze }) => {
      snooze.mutate({ categoryId: 'food', snoozed: true });
    }),
  ],
  [
    'Stop snoozing the target for Groceries in December 2026',
    labelOf(useLines, ({ snooze }) => {
      snooze.mutate({ categoryId: 'food', snoozed: false });
    }),
  ],
  [
    'Ask again for the target of Groceries in December 2026',
    labelOf(useLines, ({ askAgain }) => {
      askAgain.mutate({ categoryId: 'food' });
    }),
  ],
  [
    'Move £2.00 from Groceries to Fun in December 2026',
    labelOf(
      () => useMoveMoney(month),
      ({ mutate }) => {
        mutate({ fromCategoryId: 'food', toCategoryId: 'fun', amount: 200 });
      },
    ),
  ],
  [
    'Add the group Bills',
    labelOf(useCategoryEdits, ({ addGroup }) => {
      addGroup.mutate('Bills');
    }),
  ],
  [
    'Rename a group to Home',
    labelOf(useCategoryEdits, ({ updateGroup }) => {
      updateGroup.mutate({ id: 'g1', name: 'Home' });
    }),
  ],
  [
    'Reorder the category groups',
    labelOf(useCategoryEdits, ({ reorderGroups }) => {
      reorderGroups.mutate(['g1']);
    }),
  ],
  [
    'Add the category Pets',
    labelOf(useCategoryEdits, ({ addCategory }) => {
      addCategory.mutate({ groupId: 'g1', name: 'Pets' });
    }),
  ],
  [
    'Change the category Groceries',
    labelOf(useCategoryEdits, ({ updateCategory }) => {
      updateCategory.mutate({ id: 'food', name: 'Food' });
    }),
  ],
  [
    'Move the category Groceries',
    labelOf(useCategoryEdits, ({ moveCategory }) => {
      moveCategory.mutate({ id: 'food', groupId: null, ids: ['food'] });
    }),
  ],
  [
    'Put Cafe, 3 Dec in Groceries',
    labelOf(useCategorise, ({ mutate }) => {
      mutate({ id: 't1', categoryId: 'food', transferAccountId: null });
    }),
  ],
  [
    'Put Cafe, 3 Dec in Uncategorised',
    labelOf(useCategorise, ({ mutate }) => {
      mutate({ id: 't1', ...none });
    }),
  ],
  [
    'Make Cafe, 3 Dec a transfer',
    labelOf(useCategorise, ({ mutate }) => {
      mutate({ id: 't1', categoryId: null, transferAccountId: 'acc-2' });
    }),
  ],
  [
    'Change a transaction',
    labelOf(useCategorise, ({ mutate }) => {
      mutate({ id: 'unknown', ...none });
    }),
  ],
  [
    'Split Cafe, 3 Dec',
    labelOf(useSplit, ({ mutate }) => {
      mutate({ id: 't1', splits: [] });
    }),
  ],
  [
    'Split a transaction',
    labelOf(useSplit, ({ mutate }) => {
      mutate({ id: 'unknown', splits: [] });
    }),
  ],
  [
    'Delete Cafe, 3 Dec',
    labelOf(useRemoveTransaction, ({ mutate }) => {
      mutate(cafe);
    }),
  ],
  [
    'Change Cafe, 3 Dec',
    labelOf(
      () => useSaveTransaction(cafe),
      ({ mutate }) => {
        mutate({ date: cafe.date, memo: '', note: 'cake', tags: [], amount: -450 });
      },
    ),
  ],
  [
    'Put Card shop, 13 Dec in Fun',
    labelOf(useCategorisePending, ({ mutate }) => {
      mutate({ payment: card, categoryId: 'fun', transferAccountId: null });
    }),
  ],
  [
    'Settle Card shop, 13 Dec',
    labelOf(useSettlePending, ({ mutate }) => {
      mutate(card);
    }),
  ],
  [
    'Put Cafe, 3 Dec in Fun',
    labelOf(useCategoriseNext, ({ mutate }) => {
      mutate({ item: toDo, categoryId: 'fun', isOnBudget: true });
    }),
  ],
  [
    'Put Cafe, 3 Dec in Fun',
    labelOf(useCategoriseNext, ({ mutate }) => {
      mutate({ item: { ...toDo, importId: 'p1' }, categoryId: 'fun', isOnBudget: true });
    }),
  ],
  [
    'Sort out Pub, 3 Dec, which you typed in',
    labelOf(
      () => usePairing('typed', () => undefined),
      ({ pair }) => {
        pair('t1');
      },
    ),
  ],
  [
    'Sort out Pub, 3 Dec, which you typed in',
    labelOf(
      () => usePairing('typed', () => undefined),
      ({ choosePending }) => {
        choosePending(card);
      },
    ),
  ],
  [
    'Sort out Pub, 3 Dec, which you typed in',
    labelOf(
      () => usePairing('typed', () => undefined),
      ({ keepTyped }) => {
        keepTyped();
      },
    ),
  ],
  [
    'Sort out Pub, 3 Dec, which you typed in',
    labelOf(
      () => usePairing('typed', () => undefined),
      ({ removeTyped }) => {
        removeTyped();
      },
    ),
  ],
  [
    'Turn the rule Coffee on',
    labelOf(useRuleChanges, ({ toggle }) => {
      toggle.mutate({ id: 'r1', name: 'Coffee', enabled: true });
    }),
  ],
  [
    'Turn the rule Coffee off',
    labelOf(useRuleChanges, ({ toggle }) => {
      toggle.mutate({ id: 'r1', name: 'Coffee', enabled: false });
    }),
  ],
  [
    'Delete the rule Coffee',
    labelOf(useRuleChanges, ({ remove }) => {
      remove({ id: 'r1', name: 'Coffee' } as never);
    }),
  ],
  [
    'Reorder the rules',
    labelOf(useRuleChanges, ({ reorder }) => {
      reorder.mutate(['r1']);
    }),
  ],
  [
    'Save the rule Coffee',
    labelOf(
      () => useSaveRule(null),
      ({ mutate }) => {
        mutate({ fields: rule, isApplied: false, isOverwriting: false });
      },
    ),
  ],
  [
    'Stop the scheduled payment Rent',
    labelOf(useScheduleChanges, ({ cancel }) => {
      cancel.mutate(series);
    }),
  ],
  [
    'Delete the scheduled payment Rent',
    labelOf(useScheduleChanges, ({ remove }) => {
      remove(series);
    }),
  ],
  [
    'Reorder the scheduled payments',
    labelOf(useScheduleChanges, ({ reorder }) => {
      reorder.mutate(['s1']);
    }),
  ],
  [
    `Undo settling the payment due ${formatDate('2026-12-03')}`,
    labelOf(
      () => useUndoSettled('s1'),
      ({ mutate }) => {
        mutate('2026-12-03');
      },
    ),
  ],
  [
    'Save the scheduled payment Rent',
    labelOf(
      () => useSaveRecurring(null),
      ({ mutate }) => {
        mutate(series as never);
      },
    ),
  ],
  [
    `Dismiss Rent, due ${formatDate('2026-12-28')}`,
    labelOf(
      () => useSettlePayment(payment),
      ({ mutate }) => {
        mutate(null);
      },
    ),
  ],
  [
    'Dismiss the possible scheduled payment Gym',
    labelOf(useScheduleSuggestions, ({ dismiss }) => {
      dismiss.mutate({ key: 'k', name: 'Gym' } as never);
    }),
  ],
  [
    `Change Rent, due ${formatDate('2026-12-28')}`,
    labelOf(
      () => useSaveChange(payment),
      ({ mutate }) => {
        mutate(null);
      },
    ),
  ],
  [
    'Change the tags for Cafe',
    labelOf(
      () => usePayeeTags({ payee: { name: 'Cafe' } as never }),
      ({ save }) => {
        save.mutate(['food']);
      },
    ),
  ],
  [
    'Not the same: Cafe, CAFE LTD',
    labelOf(useSimilarPayees, ({ notSame }) => {
      notSame.mutate({ group: [{ name: 'Cafe' }, { name: 'CAFE LTD' }] } as never);
    }),
  ],
  [
    'Rearrange the home page',
    labelOf(useDashboardPage, ({ saveLayout }) => {
      saveLayout({ order: [], hidden: [], categories: [] });
    }),
  ],
  [
    'Change which notifications you get',
    labelOf(useNotificationChoices, ({ change }) => {
      change('billsAtRisk' as never, {});
    }),
  ],
  [
    'Delete the scenario New job',
    labelOf(
      () => useRemoveScenario(() => undefined),
      (remove) => {
        remove({ id: 'sc1', name: 'New job' } as never);
      },
    ),
  ],
  [
    'Delete 1 transaction',
    labelOf(useBulkActions, ({ remove }) => {
      remove.mutate([cafe]);
    }),
  ],
  [
    'Change 2 transactions',
    labelOf(useBulkRename, ({ submit }) => {
      submit(submitted());
    }),
  ],
  [
    'Add Kiosk, 3 Dec',
    labelOf(
      () => useSaveEntry(undefined),
      ({ mutate }) => {
        mutate({ ...entry, choice: 'food', total: 300, parts: [] });
      },
    ),
  ],
  [
    'Pair Pub, 3 Dec with the bank’s payment',
    labelOf(
      () => useSaveEntry({ typed, bank: cafe }),
      ({ mutate }) => {
        mutate({ ...entry, choice: null, total: 300, parts: [] });
      },
    ),
  ],
];

describe('a change made offline', () => {
  it.each(NAMED)('waits as “%s”', async (label, labels) => {
    expect(await labels()).toEqual([label]);
  });

  it('remembers what it was changed from', async () => {
    const [assigned] = await keptAfter(useLines, ({ assign }) => {
      assign.mutate({ categoryId: 'rent', amount: 1200 });
    });
    expect(assigned).toMatchObject({ body: { amount: 1200 } });
    expect(assigned?.was).toBe(100_000);
    keptChanges.forget();
    const [categorised] = await keptAfter(useCategorise, ({ mutate }) => {
      mutate({ id: 't1', categoryId: 'food', transferAccountId: null });
    });
    expect(categorised).toMatchObject({ was: { categoryId: null, transferAccountId: null } });
  });

  it('keeps both halves of moving a category to another group', async () => {
    const both = await keptAfter(useCategoryEdits, ({ moveCategory }) => {
      moveCategory.mutate({ id: 'food', groupId: 'g2', ids: ['food'] });
    });
    expect(both.map(({ path }) => path)).toEqual(['/api/categories/food', '/api/categories/order']);
  });

  it.each([
    [
      'putting a category in a pot',
      labelOf(useCategoryEdits, ({ updateCategory }) => {
        updateCategory.mutate({ id: 'food', potId: 'pot' });
      }),
    ],
    [
      'putting a group in a pot',
      labelOf(useCategoryEdits, ({ updateGroup }) => {
        updateGroup.mutate({ id: 'g1', potId: 'pot' });
      }),
    ],
    [
      'deleting a category',
      labelOf(useCategoryEdits, ({ removeCategory }) => {
        removeCategory.mutate({ id: 'food', moveTo: null });
      }),
    ],
    [
      'applying a rule',
      labelOf(
        () => useSaveRule(null),
        ({ mutate }) => {
          mutate({ fields: rule, isApplied: true, isOverwriting: false });
        },
      ),
    ],
  ])('isn’t kept when it needs a connection, such as %s', async (_what, labels) => {
    expect(await labels()).toEqual([]);
    expect(document.body).toHaveTextContent('That needs a connection, so nothing was changed.');
  });
});
