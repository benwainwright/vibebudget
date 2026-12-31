import { dashboardLayoutSchema, hasText, type DashboardLayout } from '@budget/core';

const LAYOUT_KEY = 'budget.last.home-layout';

export function findLastLayout(): DashboardLayout | undefined {
  const saved = localStorage.getItem(LAYOUT_KEY);
  return hasText(saved) ? dashboardLayoutSchema.safeParse(JSON.parse(saved)).data : undefined;
}

export function keepLayout(layout: DashboardLayout): DashboardLayout {
  localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
  return layout;
}
