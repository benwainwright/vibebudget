import type { Rule } from '@budget/core';
import { Flex, Typography } from 'antd';
import { QueryText } from '#src/components/domain/rules/QueryText/QueryText.tsx';
import { getStatementOf } from '#src/lib/rule-statements.ts';
import { RuleButtons } from './RuleButtons.tsx';
import { RuleSwitch } from './RuleSwitch.tsx';
import type { Rules } from './useRulesPage.ts';

interface RuleSummaryProperties {
  readonly rule: Rule;
  readonly rules: Rules;
}

export function RuleSummary({ rule, rules }: RuleSummaryProperties) {
  const { categories, accounts, isNarrow } = rules;
  return (
    <div style={{ overflowWrap: 'anywhere' }}>
      <Typography.Text strong>{rule.name}</Typography.Text>
      <div>
        <QueryText rule query={getStatementOf({ rule, categories, accounts })} />
      </div>
      {isNarrow && (
        <Flex justify="space-between" align="center" style={{ marginTop: 6 }}>
          <RuleSwitch rule={rule} {...rules} />
          <RuleButtons rule={rule} {...rules} />
        </Flex>
      )}
    </div>
  );
}
