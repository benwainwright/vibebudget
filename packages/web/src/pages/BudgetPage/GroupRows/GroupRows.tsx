import type { BudgetGroupLine, BudgetMonth, TargetRule } from '@budget/core';
import type { CategoriesData } from '../../../budget/arrange-budget.ts';
import type { Editing } from '../../../components/CategoryEditor/types.ts';
import { useOptimistic } from '../../../queries/useOptimistic.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { assignInBudget } from '../../../budget/assign-in-budget.ts';
import { useNavigate, Link } from 'react-router';
import { usePanelState } from '../../../components/SlideIn/usePanelRoute.ts';
import { targetInBudget, resetTargetInBudget } from '../../../budget/target-in-budget.ts';
import { snoozeInBudget } from '../../../budget/snooze-in-budget.ts';
import { isUnsaved } from '../../../cache/temporary-id.ts';
import { SortableBody } from '../../../components/Sortable/SortableBody/SortableBody.tsx';
import { pressableRow } from '../../../lib/pressable-row.ts';
import { Flex, Checkbox } from 'antd';
import { DragHandle } from '../../../components/Sortable/DragHandle/DragHandle.tsx';
import { RightOutlined, PlusOutlined, EditOutlined } from '@ant-design/icons';
import { RowTool } from '../RowTool/RowTool.tsx';
import { money } from '../../../lib/format.ts';
import { SortableLane } from '../../../components/Sortable/SortableLane/SortableLane.tsx';
import { SortableRow } from '../../../components/Sortable/SortableRow/SortableRow.tsx';
import { categoryMonthLink } from '../../../lib/search-link.ts';
import { TargetProgressBar } from '../../../components/TargetProgressBar/TargetProgressBar.tsx';
import { TargetEditor } from '../../../components/TargetEditor/TargetEditor.tsx';
import { targetAsks } from '../../../budget/budget-groups.ts';
import { ScheduledPayments } from '../../../components/ScheduledPayments/ScheduledPayments.tsx';
import { MoneyInput } from '../../../components/MoneyInput/MoneyInput.tsx';
import { CategoryActivity } from '../../../components/CategoryActivity/CategoryActivity.tsx';
import { PlainButton } from '../../../components/PlainButton/PlainButton.tsx';
import { AvailableTag } from '../AvailableTag/AvailableTag.tsx';
import { BillsShort } from '../../../components/BillsShort/BillsShort.tsx';

export function GroupRows({
  month,
  group,
  list,
  onEdit,
  expanded,
  onToggle,
  ticked,
  onTick,
}: {
  month: string;
  group: BudgetGroupLine;
  list: CategoriesData | undefined;
  onEdit: (editing: Editing) => void;
  expanded: boolean;
  onToggle?: (() => void) | undefined;
  ticked: ReadonlySet<string>;
  onTick: (ids: readonly string[], isOn: boolean) => void;
}) {
  const ids = group.categories.map((category) => category.id);
  const count = ids.filter((id) => ticked.has(id)).length;
  const isAllTicked = count > 0 && count === ids.length;
  const assign = useOptimistic({
    mutationFn: (input: { categoryId: string; amount: number }) =>
      unwrap(
        client.budget[':month'].categories[':id'].$put({
          param: { month, id: input.categoryId },
          json: { amount: input.amount },
        }),
      ),
    affects: [['budget']],
    update: (queryClient, { categoryId, amount }) =>
      queryClient.setQueryData<BudgetMonth>(['budget', month], (budget) => budget && assignInBudget({ budget, categoryId, amount })),
  });
  const navigate = useNavigate();
  const panelState = usePanelState();
  const targetChange = useOptimistic({
    mutationFn: (input: { categoryId: string; rule: TargetRule | null }) =>
      unwrap(
        client.budget[':month'].categories[':id'].target.$put({
          param: { month, id: input.categoryId },
          json: input.rule ?? { amount: null },
        }),
      ),
    affects: [['budget']],
    update: (queryClient, { categoryId, rule }) =>
      queryClient.setQueryData<BudgetMonth>(['budget', month], (budget) => budget && targetInBudget({ budget, categoryId, rule })),
  });
  const resetTarget = useOptimistic({
    mutationFn: (input: { categoryId: string; before: TargetRule }) =>
      unwrap(client.budget[':month'].categories[':id'].target.$delete({ param: { month, id: input.categoryId } })),
    affects: [['budget']],
    update: (queryClient, { categoryId, before }) =>
      queryClient.setQueryData<BudgetMonth>(['budget', month], (budget) => budget && resetTargetInBudget({ budget, categoryId, before })),
  });
  const snooze = useOptimistic({
    mutationFn: (input: { categoryId: string; snoozed: boolean }) =>
      unwrap(
        client.budget[':month'].categories[':id'].target.snooze.$put({
          param: { month, id: input.categoryId },
          json: { snoozed: input.snoozed },
        }),
      ),
    affects: [['budget']],
    update: (queryClient, { categoryId, snoozed }) =>
      queryClient.setQueryData<BudgetMonth>(['budget', month], (budget) => budget && snoozeInBudget({ budget, categoryId, snoozed })),
  });
  const saved = list?.groups.find((candidate) => candidate.id === group.id && !isUnsaved(candidate.id));
  const savedCategory = (id: string) => list?.categories.find((candidate) => candidate.id === id && !isUnsaved(id));
  const isFixed = !onToggle;
  return (
    <SortableBody id={group.id}>
      <tr
        className="app-table-group"
        data-testid={`group-${group.name}`}
        {...(ids.length > 0 &&
          pressableRow(() => {
            onTick(ids, !isAllTicked);
          }))}
      >
        <td>
          <Flex gap={8} align="center">
            <span className="row-tool row-move">
              <DragHandle name={group.name} disabled={isFixed || !saved} />
            </span>
            <Checkbox
              className="category-tick"
              aria-label={`Select all of ${group.name}`}
              disabled={ids.length === 0}
              checked={isAllTicked}
              indeterminate={count > 0 && !isAllTicked}
              onChange={(event) => {
                onTick(ids, event.target.checked);
              }}
            />
            <button type="button" className="group-toggle" aria-expanded={expanded} disabled={!onToggle} onClick={onToggle}>
              <RightOutlined aria-hidden rotate={expanded ? 90 : 0} />
              {group.name}
            </button>
            <RowTool
              label={`Add a category to ${group.name}`}
              icon={<PlusOutlined aria-hidden />}
              disabled={!saved}
              onClick={() => {
                onEdit({ kind: 'new-category', group: saved! });
              }}
            />
            <RowTool
              label={`Edit ${group.name}`}
              icon={<EditOutlined aria-hidden />}
              disabled={!saved}
              onClick={() => {
                onEdit({ kind: 'group', group: saved! });
              }}
            />
          </Flex>
        </td>
        <td className="num">{money(group.assigned)}</td>
        <td className="num hide-narrow">{money(group.activity)}</td>
        <td className="num">{money(group.available)}</td>
      </tr>
      <SortableLane id={group.id}>
        {(expanded ? group.categories : []).map((category) => (
          <SortableRow
            key={category.id}
            data-row-key={category.id}
            data-testid={`category-${category.name}`}
            {...pressableRow(() => {
              onTick([category.id], !ticked.has(category.id));
            })}
          >
            <td>
              <Flex gap={8} align="flex-start">
                <span className="row-tool row-move">
                  <DragHandle name={category.name} disabled={isFixed || !savedCategory(category.id)} />
                </span>
                <Checkbox
                  className="category-tick"
                  aria-label={`Select ${category.name}`}
                  checked={ticked.has(category.id)}
                  onChange={(event) => {
                    onTick([category.id], event.target.checked);
                  }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Flex gap={4} align="center">
                    <Link
                      to={categoryMonthLink(category.name, month)}
                      aria-label={`Activity in ${category.name}`}
                      className="category-link"
                    >
                      {category.name}
                    </Link>
                    <RowTool
                      label={`Edit ${category.name}`}
                      icon={<EditOutlined aria-hidden />}
                      disabled={!savedCategory(category.id)}
                      onClick={() => {
                        onEdit({ kind: 'category', category: savedCategory(category.id)! });
                      }}
                    />
                  </Flex>
                  {category.targetRule && category.targetProgress && (
                    <TargetProgressBar name={category.name} rule={category.targetRule} progress={category.targetProgress} />
                  )}
                  <Flex vertical align="flex-start">
                    <TargetEditor
                      name={category.name}
                      month={month}
                      rule={category.targetRule}
                      need={targetAsks(category)}
                      funded={category.targetFunded}
                      setHere={category.targetSetHere}
                      before={category.targetBefore ?? null}
                      snoozed={category.targetSnoozed}
                      disabled={isUnsaved(category.id)}
                      onSave={(rule) => {
                        targetChange.mutate({ categoryId: category.id, rule });
                      }}
                      onReset={(before) => {
                        resetTarget.mutate({ categoryId: category.id, before });
                      }}
                      onSnooze={(snoozed) => {
                        snooze.mutate({ categoryId: category.id, snoozed });
                      }}
                    />
                    <ScheduledPayments name={category.name} payments={category.scheduled} />
                  </Flex>
                </div>
              </Flex>
            </td>
            <td className="assign-cell">
              <MoneyInput
                label={`Assigned to ${category.name}`}
                value={category.assigned}
                disabled={isUnsaved(category.id)}
                onCommit={(amount) => {
                  assign.mutate({ categoryId: category.id, amount });
                }}
              />
            </td>
            <td className="num hide-narrow">
              <CategoryActivity month={month} category={category} disabled={isUnsaved(category.id)} />
            </td>
            <td className="num">
              <Flex vertical gap={4} align="flex-end">
                <PlainButton
                  aria-label={`Move money for ${category.name}`}
                  disabled={isUnsaved(category.id)}
                  onClick={() =>
                    void navigate(`/${category.available < 0 ? 'cover' : 'move'}/${category.id}?month=${month}`, { state: panelState })
                  }
                >
                  <AvailableTag category={category} month={month} />
                </PlainButton>
                <BillsShort name={category.name} short={category.billsShort} />
              </Flex>
            </td>
          </SortableRow>
        ))}
      </SortableLane>
    </SortableBody>
  );
}
