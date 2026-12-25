import { useEffect, useState } from 'react';
import { canPush, isPushOn, subscribePush, unsubscribePush } from '#src/lib/push.ts';
import { notifyError } from '#src/notify/notify.ts';

export function usePushSwitch() {
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const isSupported = canPush();

  useEffect(() => {
    if (isSupported) {
      void isPushOn().then(setSubscribed);
    }
  }, [isSupported]);

  const change = async (isOn: boolean) => {
    setBusy(true);
    try {
      await (isOn ? subscribePush() : unsubscribePush());
      setSubscribed(isOn);
    } catch (error) {
      notifyError(error as Error);
    } finally {
      setBusy(false);
    }
  };
  return { subscribed, busy, isSupported, change };
}
