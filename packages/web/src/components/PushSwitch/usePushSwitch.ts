import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { canPush, subscribePush, unsubscribePush } from '#src/lib/push.ts';
import { notifyError } from '#src/notify/notify.ts';
import { queries } from '#src/queries/queries.ts';

export function usePushSwitch() {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const isSupported = canPush();
  const { data: subscribed = null } = useQuery({ ...queries.pushOn(), enabled: isSupported });

  const change = async (isOn: boolean) => {
    const save = isOn ? subscribePush : unsubscribePush;
    setBusy(true);
    try {
      await save();
      queryClient.setQueryData(queries.pushOn().queryKey, isOn);
    } catch (error) {
      notifyError(error);
    }
    setBusy(false);
  };
  return { subscribed, busy, isSupported, change };
}
