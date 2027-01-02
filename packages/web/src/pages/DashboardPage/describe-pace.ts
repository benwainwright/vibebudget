import type { CategoryPace } from '@budget/core';
import { formatDate, formatMoneyAmount } from '#src/lib/format.ts';

export const describePace = ({ runsOutOn }: Pick<CategoryPace, 'runsOutOn'>): string =>
  runsOutOn === null ? 'On track' : `Likely to run out around ${formatDate(runsOutOn)}`;

export const describeWhatIsLeft = ({ left, isAfterBills, perDay }: Pick<CategoryPace, 'left' | 'isAfterBills' | 'perDay'>): string =>
  `${formatMoneyAmount(left)} left${isAfterBills ? ' after bills' : ''}. ${formatMoneyAmount(perDay)} a day would last the month.`;
