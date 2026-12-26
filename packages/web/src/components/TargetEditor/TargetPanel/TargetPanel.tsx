import { SlideIn } from '#src/components/SlideIn/SlideIn.tsx';
import { GivenUp } from '#src/components/TargetEditor/GivenUp.tsx';
import { Snooze } from '#src/components/TargetEditor/Snooze.tsx';
import { ResetTarget } from '#src/components/TargetEditor/ResetTarget.tsx';
import { TargetForm } from '#src/components/TargetEditor/TargetForm/TargetForm.tsx';
import { useTargetPanel } from './useTargetPanel.ts';
import type { useTargetEditor } from '#src/components/TargetEditor/useTargetEditor.ts';
import type { Properties } from '#src/components/TargetEditor/types.ts';

export type TargetPanelProperties = Readonly<
  Pick<ReturnType<typeof useTargetEditor>, 'opened' | 'setOpened' | 'setShown' | 'save'> &
    Pick<Properties, 'name' | 'rule' | 'month' | 'snoozed' | 'onSnooze' | 'givenUp' | 'onAskAgain' | 'before' | 'onReset' | 'setHere'>
>;

export function TargetPanel(properties: TargetPanelProperties) {
  const { opened, name, rule, month, before, onReset, setHere } = properties;
  const { close, closed, snooze, askAgain, remove, save, setOpened } = useTargetPanel(properties);
  return (
    <SlideIn open={opened} title={`Target for ${name}`} onClose={close} onClosed={closed}>
      {rule && <Snooze month={month} rule={rule} snoozed={properties.snoozed} onChange={snooze} />}
      <GivenUp month={month} amount={properties.givenUp} onAskAgain={askAgain} />
      <ResetTarget setOpened={setOpened} before={before} onReset={onReset} month={month} />
      <TargetForm month={month} rule={rule} setHere={setHere} onCancel={close} onDelete={remove} onSave={save} />
    </SlideIn>
  );
}
