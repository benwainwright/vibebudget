import type { DashboardLayout, DashboardSection } from '@budget/core';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import { listComputerOrder } from './computer-order.ts';

export function useShownSections({ order, hidden }: Pick<DashboardLayout, 'order' | 'hidden'>): readonly DashboardSection[] {
  const isInColumns = useIsAtLeast('lg');
  return (isInColumns ? listComputerOrder(order) : order).filter((id) => !hidden.includes(id));
}
