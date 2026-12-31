import { findToday } from '#src/lib/find-today.ts';
import { addDays, LATE_DAYS, requirePresent, type RecurringInput, type RecurringSummary } from '@budget/core';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { updateList } from '#src/cache/lists.ts';
import { getTemporaryId } from '#src/cache/temporary-id.ts';
import { updateTransactions } from '#src/cache/transaction-lists.ts';
import { notifyUndoable } from '#src/notify/notify.ts';
import { sendOnce } from '#src/offline/sent-once.ts';
import { queries } from '#src/queries/queries.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';

const AFFECTS = [['recurring'], ['transactions'], ['budget']];

const updateSchedules = (queryClient: QueryClient, change: (list: RecurringSummary[]) => RecurringSummary[]) => {
  updateList<RecurringSummary>({ queryClient, queryKey: ['recurring'], change });
};

interface PutBack {
  readonly series: RecurringSummary;
  readonly order: readonly string[];
}

const buildInputOf = ({
  name,
  frequency,
  categoryId,
  query,
  amount,
  anchorDate,
  nextDate,
  isSalary,
}: RecurringSummary): RecurringInput => ({
  name,
  frequency,
  categoryId,
  query,
  amount,
  anchorDate: requirePresent(anchorDate),
  nextDate,
  isSalary,
});

async function putBackPayments(id: string, { changes = [], settledByHand }: RecurringSummary) {
  const today = findToday();
  const ahead = changes.filter(({ date }) => date >= today);
  for (const { due, ...change } of ahead) {
    await unwrap(client.recurring[':id'].changes[':due'].$put({ param: { id, due }, json: change }, sendOnce()));
  }
  if (settledByHand?.dismissed === true && settledByHand.date >= addDays(today, -LATE_DAYS)) {
    await unwrap(
      client.recurring[':id'].payments[':date'].$post(
        { param: { id, date: settledByHand.date }, json: { transactionId: null } },
        sendOnce(),
      ),
    );
  }
}

const useRestoreSchedule = () =>
  useOptimistic({
    mutationFn: async ({ series, order }: PutBack) => {
      const saved = await unwrap(client.recurring.$post({ json: buildInputOf(series) }, sendOnce()));
      await putBackPayments(saved.id, series);
      const ids = order.map((id) => (id === series.id ? saved.id : id));
      return unwrap(client.recurring.order.$put({ json: { ids } }, sendOnce()));
    },
    kept: ({ series }) => ({ label: `Put back the scheduled payment ${series.name}` }),
    affects: AFFECTS,
    update: (queryClient, { series, order }) => {
      updateSchedules(queryClient, (list) => list.toSpliced(order.indexOf(series.id), 0, { ...series, id: getTemporaryId() }));
    },
  });

export function useRemoveSchedule() {
  const queryClient = useQueryClient();
  const restore = useRestoreSchedule();
  const remove = useOptimistic({
    mutationFn: ({ id }: RecurringSummary) => unwrap(client.recurring[':id'].$delete({ param: { id } }, sendOnce())),
    kept: ({ name }) => ({ label: `Delete the scheduled payment ${name}` }),
    affects: AFFECTS,
    update: (cache, { id }) => {
      updateSchedules(cache, (list) => list.filter((series) => series.id !== id));
      updateTransactions(cache, (transaction) => (transaction.recurringId === id ? { ...transaction, recurringId: null } : transaction));
    },
  });
  return (series: RecurringSummary) => {
    const order = (queryClient.getQueryData(queries.recurring().queryKey) ?? []).map(({ id }) => id);
    remove.mutate(series);
    notifyUndoable(`Deleted ${series.name}`, () => {
      restore.mutate({ series, order });
    });
  };
}
