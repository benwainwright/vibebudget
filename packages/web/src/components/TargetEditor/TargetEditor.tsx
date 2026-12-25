import { TargetPanel } from './TargetPanel/TargetPanel.tsx';

import { TargetButton } from './TargetButton/TargetButton.tsx';
import type { Properties } from './types.ts';

import { useTargetEditor } from './useTargetEditor.ts';

export function TargetEditor({
  name,
  month,
  rule,
  need,
  funded,
  setHere,
  before,
  snoozed,
  disabled,
  onSave,
  onReset,
  onSnooze,
}: Properties) {
  const { toGo, opened, setOpened, shown, setShown, save } = useTargetEditor({ need, funded, snoozed, onSave });

  return (
    <>
      <TargetButton setShown={setShown} setOpened={setOpened} toGo={toGo} name={name} disabled={disabled} rule={rule} snoozed={snoozed} />
      {shown && (
        <TargetPanel
          opened={opened}
          setOpened={setOpened}
          setShown={setShown}
          save={save}
          name={name}
          rule={rule}
          month={month}
          snoozed={snoozed}
          onSnooze={onSnooze}
          before={before}
          onReset={onReset}
          setHere={setHere}
        />
      )}
    </>
  );
}
