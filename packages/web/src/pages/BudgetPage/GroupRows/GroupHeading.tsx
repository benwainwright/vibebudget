import { AmountOrDash } from '#src/components/domain/money/AmountOrDash.tsx';
import { clsx } from 'clsx';
import styles from '#src/pages/BudgetPage/BudgetTable/BudgetTable.module.css';
import type { BudgetGroupLine, CategoryGroup } from '@budget/core';
import { Flex } from 'antd';
import { computeActivityWithCash } from '#src/budget/activity-with-cash.ts';
import { DragHandle } from '#src/components/core/Sortable/DragHandle/DragHandle.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';
import { buildPressableRow } from '#src/lib/pressable-row.ts';
import { GroupTick } from './GroupTick.tsx';
import { GroupToggle } from './GroupToggle.tsx';
import { GroupTools } from './GroupTools.tsx';
import type { RowTools } from './row-tools.ts';

interface GroupHeadingProperties {
  readonly group: BudgetGroupLine;
  readonly savedGroup: CategoryGroup | undefined;
  readonly tools: RowTools;
  readonly expanded: boolean;
  readonly onToggle: (groupId: string) => void;
}

export function GroupHeading({ group, savedGroup, tools, expanded, onToggle }: GroupHeadingProperties) {
  const { ticked, onTick, onEdit, isFixed } = tools;
  const ids = group.categories.map((category) => category.id);
  const count = ids.filter((id) => ticked.has(id)).length;
  const isAllTicked = count > 0 && count === ids.length;
  const tickAll = () => {
    onTick(ids, !isAllTicked);
  };
  return (
    <tr className="app-table-group" data-testid={`group-${group.name}`} {...(ids.length > 0 && buildPressableRow(tickAll))}>
      <th scope="row">
        <Flex gap={8} align="center">
          <span className={clsx(styles['rowTool'], styles['rowMove'])}>
            <DragHandle name={group.name} disabled={isFixed || !savedGroup} />
          </span>
          <GroupTick name={group.name} ids={ids} count={count} onTick={onTick} />
          <GroupToggle group={group} expanded={expanded} disabled={isFixed} onToggle={onToggle} />
          <GroupTools name={group.name} savedGroup={savedGroup} onEdit={onEdit} />
        </Flex>
      </th>
      <td className="num">
        <AmountOrDash amount={group.assigned} />
      </td>
      <td className="num hide-narrow">
        <AmountOrDash amount={computeActivityWithCash(group)} />
      </td>
      <td className="num">{formatMoneyAmount(group.available)}</td>
    </tr>
  );
}
