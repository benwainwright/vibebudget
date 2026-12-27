import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { NameToKeep } from './NameToKeep.tsx';
import type { PayeeSummary } from '@budget/core';

import { Flex, Typography, Checkbox } from 'antd';

import { useMergeForm } from './useMergeForm.ts';

export interface MergeFormProperties {
  readonly payees: PayeeSummary[];
  readonly onDone: () => void;
  readonly onCancel: () => void;
}

export function MergeForm({ payees, onDone, onCancel }: MergeFormProperties) {
  const { name, setName, shouldAddRules, setAddRules, problems, show, submit } = useMergeForm({
    payees,
    onDone,
  });

  return (
    <form onSubmit={submit} aria-label="Merge payees">
      <Flex vertical gap={16}>
        <Typography.Text>Merging {payees.map((payee) => payee.name).join(', ')}.</Typography.Text>
        <NameToKeep name={name} setName={setName} payees={payees} error={show(problems.name)} />
        <Checkbox
          checked={shouldAddRules}
          onChange={(event) => {
            setAddRules(event.target.checked);
          }}
        >
          Add a rule so future transactions with these payees get this name
        </Checkbox>
        <FormButtons save="Merge" onCancel={onCancel} />
      </Flex>
    </form>
  );
}
