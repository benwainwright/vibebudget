import type { Rule } from '@budget/core';
import type { TableProps } from 'antd';
import { isUnsaved } from '../../cache/temporary-id.ts';
import { DragHandle } from '../../components/Sortable/DragHandle/DragHandle.tsx';
import { RuleButtons } from './RuleButtons.tsx';
import { RuleSummary } from './RuleSummary.tsx';
import { RuleSwitch } from './RuleSwitch.tsx';
import type { Rules } from './useRulesPage.ts';

type Columns = NonNullable<TableProps<Rule>['columns']>;

const HANDLE_WIDTH = 40;

const wideColumns = (rules: Rules): Columns => [
  { title: 'On', key: 'on', render: (_item, rule) => <RuleSwitch rule={rule} {...rules} /> },
  { key: 'actions', align: 'right', render: (_item, rule) => <RuleButtons rule={rule} {...rules} /> },
];

export const ruleColumns = (rules: Rules): Columns => [
  { key: 'order', width: HANDLE_WIDTH, render: (_item, rule) => <DragHandle name={rule.name} disabled={isUnsaved(rule.id)} /> },
  { title: 'Rule', key: 'rule', render: (_item, rule) => <RuleSummary rule={rule} rules={rules} /> },
  ...(rules.isNarrow ? [] : wideColumns(rules)),
];
