import { hasText, type PotPlan } from '@budget/core';
import { queryOptions } from '@tanstack/react-query';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { lastPots, keepPots, POTS_CACHE } from './last-pots.ts';

interface Planned {
  readonly plan: PotPlan | null;
  readonly error: string | null;
}

function planToShow(next: Planned, previous: Planned): PotPlan | null {
  const isWaiting = next.plan !== null && next.plan.overspent.length > 0;
  return isWaiting || hasText(next.error)
    ? next.plan
    : previous.plan && { ...previous.plan, overspent: [] };
}

export const potQueries = {
  pots: () =>
    queryOptions({
      queryKey: ['pots'],
      queryFn: async ({ client: cache }) => {
        const next = await unwrap(client.pots.$get());
        const previous = lastPots({ cache, queryKey: ['pots'], next });
        const isSameAccount = previous?.settings.accountId === next.settings.accountId;
        if (
          previous !== undefined &&
          isSameAccount &&
          next.pots.length === 0 &&
          previous.pots.length > 0
        ) {
          return { ...next, pots: previous.pots, plan: planToShow(next, previous) };
        }
        if (next.pots.length > 0) {
          keepPots(['pots'], next);
        }
        return next;
      },
      ...POTS_CACHE,
    }),
  potList: () =>
    queryOptions({
      queryKey: ['pots', 'all'],
      queryFn: async ({ client: cache }) => {
        const next = await unwrap(client.pots.all.$get());
        const previous = lastPots({ cache, queryKey: ['pots', 'all'], next });
        const accounts = next.accounts.map((group) => {
          const before = previous?.accounts.find(
            (candidate) => candidate.accountId === group.accountId,
          );
          return before !== undefined && group.pots.length === 0 && before.pots.length > 0
            ? { ...group, pots: before.pots }
            : group;
        });
        const list = { ...next, accounts };
        keepPots(['pots', 'all'], list);
        return list;
      },
      ...POTS_CACHE,
    }),
};
