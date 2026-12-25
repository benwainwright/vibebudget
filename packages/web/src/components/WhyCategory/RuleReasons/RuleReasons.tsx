import type { RuleStep } from '@budget/core';
import { Typography } from 'antd';
import { RULE_OUTCOMES } from '../verdict.tsx';
import type { useWhyCategory } from '../useWhyCategory.ts';

interface RuleReasonsProperties extends Pick<ReturnType<typeof useWhyCategory>, 'name'> {
  readonly setters: RuleStep[];
}

export function RuleReasons({ name, setters }: Readonly<RuleReasonsProperties>) {
  return (
    <li>
      <Typography.Text strong>Rules that set a category: </Typography.Text>
      {setters.length === 0 && 'none match.'}
      <ul>
        {setters.map((rule) => (
          <li key={rule.id}>
            “{rule.name}” ({name(rule.categoryId, rule.transferAccountId)}) {RULE_OUTCOMES[rule.outcome]}.
          </li>
        ))}
      </ul>
    </li>
  );
}
