import { useDashboard } from '#src/queries/use-queries.ts';

export function useUpcomingCard() {
  const { data, error, isPending } = useDashboard();
  return { upcoming: data?.upcoming, hasFailed: error !== null, isLoading: isPending };
}
