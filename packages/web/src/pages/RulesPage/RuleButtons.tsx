import type { Rule } from '@budget/core';
import { isUnsaved } from '#src/cache/temporary-id.ts';
import { MoreMenu } from '#src/components/core/MoreMenu/MoreMenu.tsx';
import { deleteItem, editItem } from '#src/components/core/MoreMenu/usual-items.tsx';
import { describeRuleWarning } from './rule-warning.ts';
import type { Rules } from './useRulesPage.ts';

interface RuleButtonsProperties extends Pick<Rules, 'setEditing' | 'remove'> {
  readonly rule: Rule;
}

export function RuleButtons({ rule, setEditing, remove }: Readonly<RuleButtonsProperties>) {
  return (
    <MoreMenu
      name={rule.name}
      disabled={isUnsaved(rule.id)}
      items={[
        editItem(() => {
          setEditing(rule);
        }),
        deleteItem(describeRuleWarning(rule), () => {
          remove(rule);
        }),
      ]}
    />
  );
}
