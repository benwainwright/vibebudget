import { useDashboard } from '../../../queries/use-queries.ts';

export function useBillsAtRisk() {
  return { dashboard: useDashboard().data };
}
