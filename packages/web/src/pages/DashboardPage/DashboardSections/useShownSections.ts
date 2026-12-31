import type { DashboardLayout, DashboardSection } from '@budget/core';
import { useArrangedOrder } from './useArrangedOrder.ts';

export function useShownSections({ order, hidden }: Pick<DashboardLayout, 'order' | 'hidden'>): readonly DashboardSection[] {
  return useArrangedOrder(order).filter((id) => !hidden.includes(id));
}
