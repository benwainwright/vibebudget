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
    const save = isOn ? subscribePush : unsubscribePush;
    setBusy(true);
    try {
      await save();
      setSubscribed(isOn);
    } catch (error) {
      notifyError(error as Error);
    }
    setBusy(false);
  };
  return { subscribed, busy, isSupported, change };
}
