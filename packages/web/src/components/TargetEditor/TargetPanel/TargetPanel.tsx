import { SlideIn } from '../../SlideIn/SlideIn.tsx';
import { Snooze } from '../Snooze/Snooze.tsx';
import { ResetTarget } from '../ResetTarget/ResetTarget.tsx';
import { TargetForm } from '../TargetForm/TargetForm.tsx';
import type { useTargetEditor } from '../useTargetEditor.ts';
import type { Properties } from '../types.ts';

type TargetPanelProperties = Readonly<
  Pick<ReturnType<typeof useTargetEditor>, 'opened' | 'setOpened' | 'setShown' | 'save'> &
    Pick<Properties, 'name' | 'rule' | 'month' | 'snoozed' | 'onSnooze' | 'before' | 'onReset' | 'setHere'>
>;

export function TargetPanel({
  opened,
  setOpened,
  setShown,
  save,
  name,
  rule,
  month,
  snoozed,
  onSnooze,
  before,
  onReset,
  setHere,
}: TargetPanelProperties) {
  return (
    <SlideIn
      open={opened}
      title={`Target for ${name}`}
      onClose={() => {
        setOpened(false);
      }}
      onClosed={() => {
        setShown(false);
      }}
    >
      {rule && (
        <Snooze
          month={month}
          rule={rule}
          snoozed={snoozed}
          onChange={(next) => {
            setOpened(false);
            onSnooze(next);
          }}
        />
      )}
      <ResetTarget setOpened={setOpened} before={before} onReset={onReset} month={month} />
      <TargetForm
        month={month}
        rule={rule}
        setHere={setHere}
        onCancel={() => {
          setOpened(false);
        }}
        onDelete={
          rule
            ? () => {
                save(null);
              }
            : undefined
        }
        onSave={save}
      />
    </SlideIn>
  );
}
