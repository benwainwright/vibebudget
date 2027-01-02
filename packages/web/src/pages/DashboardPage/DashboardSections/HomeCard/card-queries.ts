import { getCurrentMonth, type DashboardSection } from '@budget/core';
import type { QueryKey } from '@tanstack/react-query';
import { FORECAST_MONTHS } from '#src/pages/DashboardPage/ForecastSummary/forecast-months.ts';
import { queries } from '#src/queries/queries.ts';

export const CARD_QUERIES: Record<DashboardSection, () => QueryKey[]> = {
  accounts: () => [queries.accounts().queryKey, queries.potList().queryKey],
  waiting: () => [queries.awaiting().queryKey],
  forecast: () => [queries.forecast({ months: String(FORECAST_MONTHS) }).queryKey],
  overspent: () => [queries.budget(getCurrentMonth()).queryKey],
  pace: () => [queries.dashboard().queryKey],
  summary: () => [queries.dashboardLayout().queryKey, queries.budget(getCurrentMonth()).queryKey, queries.dashboard().queryKey],
  uncategorised: () => [queries.dashboard().queryKey, queries.categories().queryKey],
  upcoming: () => [queries.dashboard().queryKey],
  schedules: () => [queries.scheduleSuggestions('recent').queryKey],
  prices: () => [queries.recurring().queryKey],
  review: () => [queries.review().queryKey],
  bills: () => [queries.dashboard().queryKey],
};
