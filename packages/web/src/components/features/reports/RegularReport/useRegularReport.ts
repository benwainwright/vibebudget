import { findToday } from '#src/lib/find-today.ts';
import { useRecurring } from '#src/queries/use-queries.ts';
import { listRegularCosts } from './regular-costs.ts';

export function useRegularReport() {
  const { data = [], error, isPending } = useRecurring();
  const costs = listRegularCosts(data, findToday());
  return {
    error,
    isLoading: isPending,
    isAny: costs.out.payments.length + costs.in.payments.length + costs.unknown.length > 0,
    costs,
  };
}
