import type { IsoDate } from '@budget/core';

export const formatDayAndMonth = (date: IsoDate): string =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
