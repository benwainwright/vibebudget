import type { Rule } from '@budget/core';
import type { TableProps } from 'antd';
import { isUnsaved } from '#src/cache/temporary-id.ts';
import { DragHandle } from '#src/components/core/Sortable/DragHandle/DragHandle.tsx';
import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import { RuleButtons } from './RuleButtons.tsx';
import { RuleSummary } from './RuleSummary.tsx';
import { RuleSwitch } from './RuleSwitch.tsx';
import type { Rules } from './useRulesPage.ts';

type Columns = NonNullable<TableProps<Rule>['columns']>;

const HANDLE_WIDTH = '2.5rem';
const SWITCH_WIDTH = '5rem';
const BUTTONS_WIDTH = '6.5rem';

const wideColumns = (rules: Rules): Columns => [
  {
    title: 'On',
    key: 'on',
    width: SWITCH_WIDTH,
    render: (_item, rule) => <RuleSwitch rule={rule} {...rules} />,
  },
  {
    title: <SpokenOnly>Actions</SpokenOnly>,
    key: 'actions',
    width: BUTTONS_WIDTH,
    align: 'right',
    render: (_item, rule) => <RuleButtons rule={rule} {...rules} />,
  },
];

export const ruleColumns = (rules: Rules): Columns => [
  {
    title: <SpokenOnly>Move</SpokenOnly>,
    key: 'order',
    width: HANDLE_WIDTH,
    render: (_item, rule) => <DragHandle name={rule.name} disabled={isUnsaved(rule.id)} />,
  },
  {
    title: 'Rule',
    key: 'rule',
    rowScope: 'row',
    render: (_item, rule) => <RuleSummary rule={rule} rules={rules} />,
  },
  ...(rules.isNarrow ? [] : wideColumns(rules)),
];
