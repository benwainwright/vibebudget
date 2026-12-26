import { RightOutlined } from '@ant-design/icons';
import type { BudgetGroupLine } from '@budget/core';

const QUARTER_TURN = 90;

interface GroupToggleProperties {
  readonly group: BudgetGroupLine;
  readonly expanded: boolean;
  readonly disabled: boolean;
  readonly onToggle: (groupId: string) => void;
}

export function GroupToggle({ group, expanded, disabled, onToggle }: GroupToggleProperties) {
  return (
    <button
      type="button"
      className="group-toggle"
      aria-expanded={expanded}
      disabled={disabled}
      onClick={() => {
        onToggle(group.id);
      }}
    >
      <RightOutlined aria-hidden rotate={expanded ? QUARTER_TURN : 0} />
      <span>{group.name}</span>
    </button>
  );
}
