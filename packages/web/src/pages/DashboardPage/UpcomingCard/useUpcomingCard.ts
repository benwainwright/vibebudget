import { useDashboard } from '#src/queries/use-queries.ts';

export function useUpcomingCard() {
  const { data, isLoadingError, isPending } = useDashboard();
  return { upcoming: data?.upcoming, hasFailed: isLoadingError, isLoading: isPending };
}
