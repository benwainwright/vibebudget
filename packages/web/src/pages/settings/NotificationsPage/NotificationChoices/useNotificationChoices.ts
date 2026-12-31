import { sendOnce } from '#src/offline/sent-once.ts';
import { DEFAULT_NOTIFICATION_SETTINGS, requirePresent, getValue, type NotificationChoice, type NotificationKind } from '@budget/core';
import { useQuery } from '@tanstack/react-query';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { findLoadError } from '#src/lib/find-load-error.ts';
import { queries } from '#src/queries/queries.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';

interface ChangedChoice {
  kind: NotificationKind;
  choice: NotificationChoice;
}

const { queryKey } = queries.notificationSettings();

export function useNotificationChoices() {
  const loaded = useQuery(queries.notificationSettings());
  const error = findLoadError(loaded);
  const settings = loaded.data ?? DEFAULT_NOTIFICATION_SETTINGS;
  const save = useOptimistic({
    mutationFn: ({ kind, choice }: ChangedChoice) =>
      unwrap(client.settings.notifications[':kind'].$put({ param: { kind }, json: choice }, sendOnce())),
    kept: () => ({ label: 'Change which notifications you get' }),
    scope: 'notification-settings',
    affects: [queryKey],
    update: (queryClient, { kind, choice }) =>
      queryClient.setQueryData(queryKey, (current) => ({ ...requirePresent(current), [kind]: choice })),
  });
  return {
    settings,
    isReady: loaded.data !== undefined,
    error,
    saving: save,
    change: (kind: NotificationKind, changes: Partial<NotificationChoice>) => {
      save.mutate({ kind, choice: { ...getValue(settings, kind), ...changes } });
    },
  };
}
