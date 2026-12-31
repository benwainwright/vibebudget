import { DASHBOARD_SECTIONS, type DashboardSection } from '@budget/core';

const FIRST = new Set<DashboardSection>(['uncategorised', 'upcoming']);
const LAST = new Set<DashboardSection>(['accounts']);

export function listComputerOrder(order: readonly DashboardSection[]): readonly DashboardSection[] {
  const isUnchanged = order.join(' ') === DASHBOARD_SECTIONS.join(' ');
  if (!isUnchanged) {
    return order;
  }
  const between = order.filter((id) => !FIRST.has(id) && !LAST.has(id));
  return [...FIRST, ...between, ...LAST];
}
