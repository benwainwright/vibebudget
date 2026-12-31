import type { DashboardSection } from '@budget/core';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import { listComputerOrder } from './computer-order.ts';

export function useArrangedOrder(order: readonly DashboardSection[]): readonly DashboardSection[] {
  const isInColumns = useIsAtLeast('lg');
  return isInColumns ? listComputerOrder(order) : order;
}
