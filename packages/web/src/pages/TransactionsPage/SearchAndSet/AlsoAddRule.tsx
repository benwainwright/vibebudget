import { SwitchField } from '#src/components/core/SwitchField.tsx';
import type { Proposal } from './describe-changes.ts';
import { canBeRule } from './rule-from.ts';

interface AlsoAddRuleProperties {
  readonly proposal: Proposal;
  readonly checked: boolean;
  readonly onChange: (isWanted: boolean) => void;
}

export function AlsoAddRule({ proposal, checked, onChange }: AlsoAddRuleProperties) {
  const { shownOnly } = proposal;
  return (
    canBeRule(proposal) && (
      <SwitchField
        label="Also add a rule, so future ones get this too"
        description={shownOnly !== undefined && `The rule covers every account, not only ${shownOnly}.`}
        checked={checked}
        onChange={onChange}
      />
    )
  );
}
