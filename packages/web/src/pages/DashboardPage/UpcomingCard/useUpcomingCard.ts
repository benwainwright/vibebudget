import { useDashboard } from '#src/queries/use-queries.ts';

export function useUpcomingCard() {
  return { upcoming: useDashboard().data?.upcoming };
}
