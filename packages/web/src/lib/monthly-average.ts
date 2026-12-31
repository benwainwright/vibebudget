import { getCurrentMonth, requirePresent, sum, type Minor, type Month } from '@budget/core';

interface MonthlyAverageInput {
  amounts: readonly Minor[];
  months: readonly Month[];
  current?: Month;
}

export function computeMonthlyAverage({ amounts, months, current = getCurrentMonth() }: MonthlyAverageInput): Minor {
  const finished = months.filter((month) => month < current).length;
  const started = months.filter((month) => month <= current).length;
  const counted = requirePresent([finished, started, months.length].find((count) => count > 0));
  return Math.round(sum(amounts.slice(0, counted)) / counted);
}
