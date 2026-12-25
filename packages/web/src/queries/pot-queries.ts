import { queryOptions } from '@tanstack/react-query';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { lastPots, keepPots, POTS_CACHE } from './last-pots.ts';

export const potQueries = {
  pots: () =>
    queryOptions({
      queryKey: ['pots'],
      queryFn: async ({ client: cache }) => {
        const next = await unwrap(client.pots.$get());
        const previous = lastPots(cache, ['pots']) as typeof next | undefined;
        const vanished = next.pots.length === 0 && previous?.pots.length && previous.settings.accountId === next.settings.accountId;
        if (vanished) {
          return { ...next, pots: previous.pots, plan: next.error ? next.plan : previous.plan };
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
        const previous = lastPots(cache, ['pots', 'all']) as typeof next | undefined;
        const accounts = next.accounts.map((group) => {
          const before = previous?.accounts.find((candidate) => candidate.accountId === group.accountId);
          return group.pots.length === 0 && before?.pots.length ? { ...group, pots: before.pots } : group;
        });
        const list = { ...next, accounts };
        keepPots(['pots', 'all'], list);
        return list;
      },
      ...POTS_CACHE,
    }),
};
