import {
  addDays,
  buildPriceKey,
  findPriceRise,
  findUnrecognisedRise,
  LATE_DAYS,
  type IsoDate,
  type PriceRise,
  type RecurringTransaction,
} from '@budget/core';
import type { Repository } from '#src/repository/repository.ts';
import type { RecurringMatch } from '#src/repository/schedules.ts';
import { listDismissed } from './dismissed.ts';
import { readQueryNames } from './names.ts';

const LOOK_BACK_DAYS = LATE_DAYS + LATE_DAYS;

interface PriceRisesInput {
  repository: Repository;
  recurring: readonly RecurringTransaction[];
  matches: readonly RecurringMatch[];
  today: IsoDate;
}

export async function readPriceRises({ repository, recurring, matches, today }: PriceRisesInput): Promise<ReadonlyMap<string, PriceRise>> {
  const [dismissed, unlinked, names] = await Promise.all([
    listDismissed(repository),
    repository.transactions.listScheduleCandidates(addDays(today, -LOOK_BACK_DAYS), today),
    readQueryNames(repository),
  ]);
  return new Map(
    recurring.flatMap((schedule) => {
      const own = matches.filter(({ recurringId }) => recurringId === schedule.id);
      const seen = own.flatMap(({ transaction }) => transaction ?? []);
      const paid = own.map(({ date }) => date);
      const rise = findPriceRise(schedule, seen) ?? findUnrecognisedRise({ schedule, paid, unlinked, today, names });
      return rise && !dismissed.includes(buildPriceKey(schedule.id, rise.now)) ? [[schedule.id, rise] as const] : [];
    }),
  );
}
