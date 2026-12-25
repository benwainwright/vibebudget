import { Alert } from 'antd';
import { Muted } from '#src/components/Muted.tsx';
import { SwitchField } from '#src/components/SwitchField.tsx';
import { usePushSwitch } from './usePushSwitch.ts';

export function PushSwitch() {
  const { subscribed, busy, isSupported, change } = usePushSwitch();
  if (!isSupported) {
    return (
      <Muted small>
        To be told when a warning turns red, add the app to your home screen, open it from there, and switch notifications on here.
      </Muted>
    );
  }
  if (subscribed === null) {
    return <Alert type="info" title="Checking notifications…" />;
  }
  return (
    <SwitchField
      label="Notify me on this device"
      description="When a sync turns a warning red (an overspent category, a bill that might bounce, money running out, or a transaction no rule could categorise), even with the app closed. Tap it to open the home page."
      checked={subscribed}
      disabled={busy}
      onChange={(isOn) => void change(isOn)}
    />
  );
}
