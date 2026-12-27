import type { Rule } from '@budget/core';
import { Switch } from 'antd';
import { SavedUnder } from '#src/components/core/SavedNote/SavedUnder.tsx';
import { isUnsaved } from '#src/cache/temporary-id.ts';
import type { Rules } from './useRulesPage.ts';

interface RuleSwitchProperties extends Pick<Rules, 'toggle'> {
  readonly rule: Rule;
}

export function RuleSwitch({ rule, toggle }: Readonly<RuleSwitchProperties>) {
  return (
    <SavedUnder saving={{ ...toggle, isSuccess: toggle.isSuccess && toggle.variables.id === rule.id }}>
      <Switch
        aria-label={`${rule.name} is on`}
        disabled={isUnsaved(rule.id)}
        checked={rule.enabled}
        onChange={(checked) => {
          toggle.mutate({ id: rule.id, name: rule.name, enabled: checked });
        }}
      />
    </SavedUnder>
  );
}
