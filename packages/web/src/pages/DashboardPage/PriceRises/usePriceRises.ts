import { buildPriceKey, coverAmount, type PriceRise, type RecurringSummary } from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { updateList } from '#src/cache/lists.ts';
import { formatMoneyAmount } from '#src/lib/format.ts';
import { notifyUndoable } from '#src/notify/notify.ts';
import { sendOnce } from '#src/offline/sent-once.ts';
import { useRecurring } from '#src/queries/use-queries.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';

export interface Risen {
  series: RecurringSummary;
  rise: PriceRise;
}

interface Priced {
  series: RecurringSummary;
  amount: number;
  query: string;
}

const RECURRING = ['recurring'];

const showWithoutRise = (queryClient: QueryClient, shown: RecurringSummary) => {
  updateList<RecurringSummary>({
    queryClient,
    queryKey: RECURRING,
    change: (list) => list.map((series) => (series.id === shown.id ? { ...shown, priceRise: null } : series)),
  });
};

const useSetPrice = () =>
  useOptimistic({
    mutationFn: ({ series, amount, query }: Priced) =>
      unwrap(client.recurring[':id'].$patch({ param: { id: series.id }, json: { amount, query } }, sendOnce())),
    kept: ({ series, amount }) => ({ label: `Change ${series.name} to ${formatMoneyAmount(-amount)}` }),
    affects: [RECURRING, ['budget'], ['dashboard'], ['transactions']],
    update: (queryClient, { series, amount, query }) => {
      showWithoutRise(queryClient, { ...series, amount, query });
    },
  });

const useDismissRise = () =>
  useOptimistic({
    mutationFn: ({ series, rise }: Risen) =>
      unwrap(client.recurring.suggestions.dismiss.$post({ json: { key: buildPriceKey(series.id, rise.now) } }, sendOnce())),
    kept: ({ series }) => ({ label: `Dismiss the price rise for ${series.name}` }),
    affects: [RECURRING],
    update: (queryClient, { series }) => {
      showWithoutRise(queryClient, series);
    },
  });

export function usePriceRises() {
  const risen = (useRecurring().data ?? []).flatMap((series): Risen[] => (series.priceRise ? [{ series, rise: series.priceRise }] : []));
  const { mutate: savePrice } = useSetPrice();
  const dismiss = useDismissRise();
  const accept = ({ series, rise }: Risen) => {
    savePrice({ series, amount: rise.now, query: coverAmount(series.query, rise.now) });
    notifyUndoable(`${series.name} is now ${formatMoneyAmount(-rise.now)}`, () => {
      savePrice({ series, amount: rise.was, query: series.query });
    });
  };
  return { risen, accept, dismiss: dismiss.mutate };
}
