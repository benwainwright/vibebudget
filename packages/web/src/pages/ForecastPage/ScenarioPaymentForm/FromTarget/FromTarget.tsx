import { Muted } from '../../../../components/Muted/Muted.tsx';
import { describeTarget } from '../../../../lib/describe-target.ts';
import { SwitchField } from '../../../../components/SwitchField/SwitchField.tsx';
import type { useScenarioPaymentForm } from '../useScenarioPaymentForm.ts';

type FromTargetProperties = Readonly<Pick<ReturnType<typeof useScenarioPaymentForm>, 'target' | 'fromTarget' | 'setFromTarget'>>;

export function FromTarget({ target, fromTarget, setFromTarget }: FromTargetProperties) {
  return (
    <>
      {target?.short && (
        <Muted small>
          Paid on top of the target, {describeTarget(target.rule)}. If the target already covers it, there’s no need to add it here.
        </Muted>
      )}
      {target && !target.short && (
        <SwitchField
          label="Pay it with what the target saves up"
          description={`The target is ${describeTarget(target.rule)}. Switched off, this is on top of it.`}
          checked={fromTarget}
          onChange={setFromTarget}
        />
      )}
    </>
  );
}
