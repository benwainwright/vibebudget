import type { DashboardLayout, DashboardSection } from '@budget/core';
import { useFirstRows } from '#src/components/FirstRows/useFirstRows.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';

const CARDS_ON_SCREEN = 3;

export function useShownSections({ order, hidden }: Pick<DashboardLayout, 'order' | 'hidden'>): readonly DashboardSection[] {
  const isInColumns = useIsAtLeast('lg');
  const items = order.filter((id) => !hidden.includes(id));
  return useFirstRows({ items, count: isInColumns ? items.length : CARDS_ON_SCREEN });
}
