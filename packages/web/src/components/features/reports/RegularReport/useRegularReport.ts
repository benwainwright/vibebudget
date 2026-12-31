import { findLoadError } from '#src/lib/find-load-error.ts';
import { findToday } from '#src/lib/find-today.ts';
import { useRecurring } from '#src/queries/use-queries.ts';
import { listRegularCosts } from './regular-costs.ts';

export function useRegularReport() {
  const recurring = useRecurring();
  const costs = listRegularCosts(recurring.data ?? [], findToday());
  return {
    error: findLoadError(recurring),
    isLoading: recurring.isPending,
    isAny: costs.out.payments.length + costs.in.payments.length + costs.unknown.length > 0,
    costs,
  };
}
