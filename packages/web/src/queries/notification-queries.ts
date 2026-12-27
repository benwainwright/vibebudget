import { queryOptions } from '@tanstack/react-query';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { isPushOn } from '#src/lib/push.ts';

export const notificationQueries = {
  notificationSettings: () =>
    queryOptions({
      queryKey: ['notification-settings'],
      queryFn: () => unwrap(client.settings.notifications.$get()),
    }),
  notificationCounts: () =>
    queryOptions({
      queryKey: ['notification-counts'],
      queryFn: () => unwrap(client.notifications.counts.$get()),
      staleTime: 0,
    }),
  pushOn: () =>
    queryOptions({ queryKey: ['push-on'], queryFn: isPushOn, staleTime: 0, networkMode: 'always' }),
};
