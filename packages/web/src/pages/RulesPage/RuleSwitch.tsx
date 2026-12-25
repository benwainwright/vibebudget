import type { Rule } from '@budget/core';
import { Switch } from 'antd';
import { isUnsaved } from '../../cache/temporary-id.ts';
import type { Rules } from './useRulesPage.ts';

interface RuleSwitchProperties extends Pick<Rules, 'toggle'> {
  readonly rule: Rule;
}

export function RuleSwitch({ rule, toggle }: Readonly<RuleSwitchProperties>) {
  return (
    <Switch
      aria-label={`${rule.name} is on`}
      disabled={isUnsaved(rule.id)}
      checked={rule.enabled}
      onChange={(checked) => {
        toggle.mutate({ id: rule.id, enabled: checked });
      }}
    />
  );
}
