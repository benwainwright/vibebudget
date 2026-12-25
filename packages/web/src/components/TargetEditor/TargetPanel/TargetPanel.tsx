import { SlideIn } from '#src/components/SlideIn/SlideIn.tsx';
import { Snooze } from '../Snooze.tsx';
import { ResetTarget } from '../ResetTarget.tsx';
import { TargetForm } from '../TargetForm/TargetForm.tsx';
import { useTargetPanel } from './useTargetPanel.ts';
import type { useTargetEditor } from '../useTargetEditor.ts';
import type { Properties } from '../types.ts';

export type TargetPanelProperties = Readonly<
  Pick<ReturnType<typeof useTargetEditor>, 'opened' | 'setOpened' | 'setShown' | 'save'> &
    Pick<Properties, 'name' | 'rule' | 'month' | 'snoozed' | 'onSnooze' | 'before' | 'onReset' | 'setHere'>
>;

export function TargetPanel(properties: TargetPanelProperties) {
  const { opened, name, rule, month, before, onReset, setHere } = properties;
  const { close, closed, snooze, remove, save, setOpened } = useTargetPanel(properties);
  return (
    <SlideIn open={opened} title={`Target for ${name}`} onClose={close} onClosed={closed}>
      {rule && <Snooze month={month} rule={rule} snoozed={properties.snoozed} onChange={snooze} />}
      <ResetTarget setOpened={setOpened} before={before} onReset={onReset} month={month} />
      <TargetForm month={month} rule={rule} setHere={setHere} onCancel={close} onDelete={remove} onSave={save} />
    </SlideIn>
  );
}
