import { SaveButtons } from './SaveButtons/SaveButtons.tsx';
import { type Rule } from '@budget/core';
import type { RuleStart } from './types.ts';

import { isSettingCategory } from '../../pages/RulesPage/apply-rules.ts';

import { Flex } from 'antd';
import { TextField } from '../TextField/TextField.tsx';
import { QueryEditor } from '../QueryEditor/QueryEditor.tsx';
import { SwitchField } from '../SwitchField/SwitchField.tsx';

import { useRuleForm } from './useRuleForm.ts';

export interface RuleFields {
  name: string;
  query: string;
  categoryId: string | null;
  transferAccountId: string | null;
  payee: string | null;
  memo: string | null;
  enabled: boolean;
}

export interface RuleFormProperties {
  readonly rule: Rule | null;
  readonly initial?: RuleStart | undefined;
  readonly onDone: () => void;
}

export function RuleForm({ rule, initial, onDone }: RuleFormProperties) {
  const { name, setName, statement, setStatement, enabled, setEnabled, overwrite, setOverwrite, submit } = useRuleForm({
    rule,
    initial,
    onDone,
  });

  return (
    <form onSubmit={submit} aria-label="Rule">
      <Flex vertical gap={16}>
        <TextField label="Name" value={name} onChange={setName} />
        <QueryEditor value={statement} onChange={setStatement} rule />
        <SwitchField label="Rule is on" checked={enabled} onChange={setEnabled} />
        {isSettingCategory(statement) && (
          <SwitchField
            label="Apply to transactions that already have a category"
            description="With “Save and apply”, everything this rule matches gets its category, even where a schedule or an earlier rule gave another, apart from splits, transfers and categories you chose yourself."
            checked={overwrite}
            onChange={setOverwrite}
          />
        )}
        <SaveButtons />
      </Flex>
    </form>
  );
}
