import { useDashboard } from '#src/queries/use-queries.ts';

export function useBillsAtRisk() {
  return { dashboard: useDashboard().data };
}
