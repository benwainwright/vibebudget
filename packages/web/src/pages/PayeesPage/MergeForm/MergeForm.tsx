import { PanelForm } from '#src/components/core/PanelForm/PanelForm.tsx';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { NameToKeep } from './NameToKeep.tsx';
import type { PayeeSummary } from '@budget/core';

import { SwitchField } from '#src/components/core/SwitchField.tsx';
import { Typography } from 'antd';

import { useMergeForm } from './useMergeForm.ts';

export interface MergeFormProperties {
  readonly payees: PayeeSummary[];
  readonly onDone: () => void;
  readonly onCancel: () => void;
}

export function MergeForm({ payees, onDone, onCancel }: MergeFormProperties) {
  const { name, setName, shouldAddRules, setAddRules, problems, show, submit } = useMergeForm({ payees, onDone });

  return (
    <PanelForm
      onSubmit={submit}
      aria-label="Merge payees"
      buttons={<FormButtons needsConnection save="Merge" entered={[name, shouldAddRules]} onCancel={onCancel} />}
    >
      <Typography.Text>Merging {payees.map((payee) => payee.name).join(', ')}.</Typography.Text>
      <NameToKeep name={name} setName={setName} payees={payees} error={show(problems.name)} />
      <SwitchField
        label="Add a rule so future transactions with these payees get this name"
        checked={shouldAddRules}
        onChange={setAddRules}
      />
    </PanelForm>
  );
}
