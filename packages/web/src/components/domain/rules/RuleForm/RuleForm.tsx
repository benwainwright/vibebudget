import { PanelForm } from '#src/components/core/PanelForm/PanelForm.tsx';
import { SaveButtons } from './SaveButtons.tsx';
import { definedOnly, type Rule } from '@budget/core';
import type { RuleStart } from './types.ts';

import { isSettingCategory } from '#src/pages/RulesPage/apply-rules.ts';

import { FocusOnceOpen } from '#src/components/core/FocusOnceOpen/FocusOnceOpen.tsx';
import { TextField } from '#src/components/core/TextField.tsx';
import { QueryEditor } from '#src/components/domain/rules/QueryEditor/QueryEditor.tsx';
import { SwitchField } from '#src/components/core/SwitchField.tsx';

import { useRuleForm } from './useRuleForm.ts';

export interface RuleFormProperties {
  readonly rule: Rule | null;
  readonly initial?: RuleStart | undefined;
  readonly onDone: () => void;
  readonly onAdded?: (name: string) => void;
  readonly onDelete?: () => void;
}

export function RuleForm({ rule, initial, onDone, onAdded, onDelete }: RuleFormProperties) {
  const { name, setName, statement, setStatement, enabled, setEnabled, overwrite, setOverwrite, problems, show, submit } = useRuleForm({
    rule,
    initial,
    onDone,
    ...definedOnly({ onAdded }),
  });

  return (
    <PanelForm
      onSubmit={submit}
      aria-label="Rule"
      buttons={<SaveButtons entered={[name, statement, enabled, overwrite]} rule={rule} onCancel={onDone} onDelete={onDelete} />}
    >
      <FocusOnceOpen isWanted={rule === null}>
        <TextField label="Name" value={name} onChange={setName} error={show(problems.name)} />
      </FocusOnceOpen>
      <QueryEditor value={statement} onChange={setStatement} error={show(problems.statement)} rule />
      <SwitchField label="Rule is on" checked={enabled} onChange={setEnabled} />
      {isSettingCategory(statement) && (
        <SwitchField
          label="Apply to transactions that already have a category"
          description="With “Save and apply”, everything this rule matches gets its category, even where a scheduled payment or an earlier rule gave another, apart from splits, transfers and categories you chose yourself."
          checked={overwrite}
          onChange={setOverwrite}
        />
      )}
    </PanelForm>
  );
}
