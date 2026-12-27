import {
  badgeCount,
  isBadgeUsed,
  type NotificationCounts,
  type NotificationSettings,
} from '@budget/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { canBadge, showBadge } from '#src/lib/badge.ts';
import { canPush } from '#src/lib/push.ts';
import { queries } from '#src/queries/queries.ts';
import { afterEveryChange } from './after-every-change.ts';

function badgeToShow(
  settings: NotificationSettings | undefined,
  counts: NotificationCounts | undefined,
): number | null {
  if (settings === undefined) {
    return null;
  }
  if (!isBadgeUsed(settings)) {
    return 0;
  }
  return counts === undefined ? null : badgeCount(settings, counts);
}

export function useAppBadge() {
  const queryClient = useQueryClient();
  const pushOn = useQuery({ ...queries.pushOn(), enabled: canPush() && canBadge() });
  const isBadged = pushOn.data === true;
  const settings = useQuery({ ...queries.notificationSettings(), enabled: isBadged }).data;
  const isCounted = isBadged && settings !== undefined && isBadgeUsed(settings);
  const counts = useQuery({ ...queries.notificationCounts(), enabled: isCounted });
  const freshCounts = counts.isFetchedAfterMount ? counts.data : undefined;
  const badge = isBadged ? badgeToShow(settings, freshCounts) : null;

  useEffect(() => {
    if (badge !== null) {
      showBadge(badge);
    }
  }, [badge]);

  useEffect(
    () =>
      isCounted
        ? afterEveryChange(
            queryClient,
            () => void queryClient.invalidateQueries(queries.notificationCounts()),
          )
        : undefined,
    [isCounted, queryClient],
  );
}
