import type { Frequency, Minor, IsoDate } from '@budget/core';

export interface RecurringInput {
  name: string;
  frequency: Frequency;
  categoryId: string | null;
  query: string;
  amount: Minor | null;
  anchorDate: IsoDate | null;
  nextDate: IsoDate | null;
  isSalary: boolean;
}

export const buildBlankSchedule = (): RecurringInput => ({
  name: '',
  frequency: 'monthly',
  categoryId: null,
  query: '',
  amount: null,
  anchorDate: null,
  nextDate: null,
  isSalary: false,
});
