import { groupBy } from '#src/collections.ts';
import { required } from '#src/lookup.ts';
import type { ScheduleMatch } from '#src/scheduled.ts';
import type { AutoBudgetInput } from './types.ts';

export function paidDates(matches: readonly ScheduleMatch[]): AutoBudgetInput['paid'] {
  const bySchedule = groupBy(matches, (match) => required(match.recurringId));
  return new Map([...bySchedule].map(([id, paidBy]) => [id, paidBy.map((match) => match.date)]));
}
