import type { DashboardSection } from '@budget/core';

export const SECTION_NAMES: Record<DashboardSection, string> = {
  accounts: 'Accounts',
  waiting: 'Waiting for the bank',
  forecast: 'Forecast',
  overspent: 'Overspent categories',
  pace: 'Running out early',
  uncategorised: 'Recent',
  upcoming: 'Coming up',
  schedules: 'Possible scheduled payments',
  prices: 'Price rises',
  review: 'Monthly review',
  bills: 'Bills at risk',
  summary: 'Budget summary',
};
