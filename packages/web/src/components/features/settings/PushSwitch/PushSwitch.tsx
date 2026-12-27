import { Muted } from '#src/components/core/Muted.tsx';
import { SwitchField } from '#src/components/core/SwitchField.tsx';
import { usePushSwitch } from './usePushSwitch.ts';

export function PushSwitch() {
  const { subscribed, busy, isSupported, saving, change } = usePushSwitch();
  if (!isSupported) {
    return (
      <Muted small>
        To get notifications on this device, add the app to your home screen, open it from there,
        and switch them on here.
      </Muted>
    );
  }
  return (
    <SwitchField
      label="Notify me on this device"
      description="Shows notifications here, and a number on the app’s icon, even with the app closed. Choose what for below."
      checked={subscribed}
      disabled={busy}
      saving={saving}
      onChange={(isOn) => void change(isOn)}
    />
  );
}
