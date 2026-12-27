import { PanelForm } from '#src/components/core/PanelForm/PanelForm.tsx';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { TextField } from '#src/components/core/TextField.tsx';
import { isOnlyRenaming, mergeWords } from './merge-words.ts';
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
  const words = mergeWords(payees);
  const names = payees.map((payee) => payee.name).join(', ');
  const error = show(problems.name);

  return (
    <PanelForm
      onSubmit={submit}
      aria-label={words.title}
      buttons={<FormButtons needsConnection save={words.action} entered={[name, shouldAddRules]} onCancel={onCancel} />}
    >
      {isOnlyRenaming(payees) ? (
        <TextField label={`New name for ${names}`} value={name} onChange={setName} error={error} />
      ) : (
        <>
          <Typography.Text>Merging {names}.</Typography.Text>
          <NameToKeep name={name} setName={setName} payees={payees} error={error} />
        </>
      )}
      <SwitchField label={words.rule} checked={shouldAddRules} onChange={setAddRules} />
    </PanelForm>
  );
}
