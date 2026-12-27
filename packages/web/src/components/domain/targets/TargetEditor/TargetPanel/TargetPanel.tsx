import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { GivenUp } from '#src/components/domain/targets/TargetEditor/GivenUp.tsx';
import { Snooze } from '#src/components/domain/targets/TargetEditor/Snooze.tsx';
import { ResetTarget } from '#src/components/domain/targets/TargetEditor/ResetTarget.tsx';
import { TargetForm } from '#src/components/domain/targets/TargetEditor/TargetForm/TargetForm.tsx';
import { useTargetPanel } from './useTargetPanel.ts';
import type { useTargetEditor } from '#src/components/domain/targets/TargetEditor/useTargetEditor.ts';
import type { Properties } from '#src/components/domain/targets/TargetEditor/types.ts';

export type TargetPanelProperties = Readonly<
  Pick<ReturnType<typeof useTargetEditor>, 'opened' | 'setOpened' | 'setShown' | 'save'> &
    Pick<
      Properties,
      'name' | 'rule' | 'month' | 'snoozed' | 'onSnooze' | 'onDelete' | 'givenUp' | 'onAskAgain' | 'before' | 'onReset' | 'setHere'
    >
>;

export function TargetPanel(properties: TargetPanelProperties) {
  const { opened, name, rule, month, before, onReset, setHere } = properties;
  const { close, closed, snooze, askAgain, remove, save, setOpened } = useTargetPanel(properties);
  return (
    <SlideIn isWide open={opened} title={`${rule ? 'Edit' : 'Add'} target for ${name}`} onClose={close} onClosed={closed}>
      <TargetForm
        intro={
          <>
            {rule && <Snooze month={month} rule={rule} snoozed={properties.snoozed} onChange={snooze} />}
            <GivenUp month={month} amount={properties.givenUp} onAskAgain={askAgain} />
            <ResetTarget setOpened={setOpened} before={before} onReset={onReset} month={month} />
          </>
        }
        month={month}
        rule={rule}
        setHere={setHere}
        onCancel={close}
        onDelete={remove}
        onSave={save}
      />
    </SlideIn>
  );
}
