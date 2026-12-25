import {
  addMonths,
  billsShort,
  currentMonth,
  formatMonth,
  type BudgetCategoryLine,
  type BudgetGroupLine,
  type BudgetMonth,
  type TargetRule,
} from '@budget/core';
import {
  DownOutlined,
  EditOutlined,
  EyeInvisibleOutlined,
  HolderOutlined,
  LeftOutlined,
  PlusOutlined,
  RightOutlined,
  SearchOutlined,
  SyncOutlined,
  ThunderboltOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import { Alert, Button, Card, Checkbox, Dropdown, Flex, Input, Spin, Tag, Typography } from 'antd';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { client, unwrap } from '../api.ts';
import { searchGroups, targetAsks, targetToGo, useCollapsedGroups, useTicked } from '../budgetGroups.ts';
import { moveAmongShown, sorted, useCategoryEdits, type CategoriesData } from '../categoryEdits.ts';
import { CategoryActivity } from '../components/CategoryActivity.tsx';
import { CategoryEditor, type Editing } from '../components/CategoryEditor.tsx';
import { CategorySummary } from '../components/CategorySummary.tsx';
import { MoneyInput } from '../components/MoneyInput.tsx';
import { ConfirmPanel, usePanelState } from '../components/SlideIn.tsx';
import { DragHandle, SortableBody, SortableLane, SortableLanes, SortableRow, fillShown, type Lane } from '../components/Sortable.tsx';
import { BillsShort, ScheduledPayments } from '../components/ScheduledPayments.tsx';
import { TargetEditor } from '../components/TargetEditor.tsx';
import { TargetProgressBar } from '../components/TargetProgressBar.tsx';
import { money } from '../format.ts';
import { isUnsaved } from '../cache.ts';
import { queries, useAutoBudget, useBudget, useCategories, useOptimistic, useRebudget } from '../queries.ts';
import { Muted, PlainButton, pressableRow } from '../ui.tsx';
import { categoryMonthLink, searchLink } from '../searchLink.ts';

function ReadyToAssign({ amount }: { amount: number }) {
  const type = amount > 0 ? 'success' : amount < 0 ? 'danger' : 'secondary';
  const background = amount > 0 ? '#f6ffed' : amount < 0 ? '#fff5f5' : '#f5f5f5';
  const caption = amount > 0 ? 'Give these pounds a job' : amount < 0 ? 'You have assigned more than you have' : 'All money assigned';
  return (
    <Card size="small" style={{ background }} className="ready-to-assign" data-testid="ready-to-assign">
      <Typography.Text type={type} strong style={{ fontSize: 20, display: 'block' }}>
        {money(amount)}
      </Typography.Text>
      <Typography.Text strong style={{ display: 'block' }}>
        Ready to Assign
      </Typography.Text>
      <Muted small>{caption}</Muted>
    </Card>
  );
}

/**
 * Shows a new amount assigned to a category straight away: the category, its
 * group, the month's totals and Ready to Assign all move by the difference.
 */
export function assignInBudget(budget: BudgetMonth, categoryId: string, amount: number): BudgetMonth {
  const old = budget.groups.flatMap((group) => group.categories).find((category) => category.id === categoryId);
  if (!old) return budget;
  const delta = amount - old.assigned;
  return {
    ...budget,
    readyToAssign: budget.readyToAssign - delta,
    assigned: budget.assigned + delta,
    available: budget.available + delta,
    groups: budget.groups.map((group) =>
      group.categories.some((category) => category.id === categoryId)
        ? {
            ...group,
            assigned: group.assigned + delta,
            available: group.available + delta,
            categories: group.categories.map((category) =>
              category.id === categoryId
                ? {
                    ...category,
                    assigned: amount,
                    available: category.available + delta,
                    targetFunded: category.target === null ? category.targetFunded : category.targetFunded + delta,
                    // A month that's over has no bills still to come.
                    billsShort:
                      budget.month < currentMonth()
                        ? 0
                        : billsShort(category.scheduled, category.available + delta - (category.owedBefore ?? 0), budget.billsUntil),
                  }
                : category,
            ),
          }
        : group,
    ),
  };
}

/**
 * Shows a category's new target straight away. What it asks of the month
 * comes from the server; until then a monthly one's amount stands in.
 */
export function targetInBudget(budget: BudgetMonth, categoryId: string, rule: TargetRule | null): BudgetMonth {
  return {
    ...budget,
    groups: budget.groups.map((group) => ({
      ...group,
      categories: group.categories.map((category) =>
        category.id === categoryId
          ? {
              ...category,
              target: rule?.amount ?? null,
              targetLikely: null,
              targetRule: rule,
              targetSetHere: true,
              // Setting it again this month still goes back to the earlier month's.
              targetBefore: category.targetSetHere ? category.targetBefore : category.targetRule,
            }
          : category,
      ),
    })),
  };
}

/** Shows a category's target back as the earlier month's straight away. What it asks of the month comes from the server. */
export function resetTargetInBudget(budget: BudgetMonth, categoryId: string, before: TargetRule): BudgetMonth {
  return {
    ...budget,
    groups: budget.groups.map((group) => ({
      ...group,
      categories: group.categories.map((category) =>
        category.id === categoryId
          ? {
              ...category,
              target: before.amount,
              targetLikely: null,
              targetRule: before,
              targetSetHere: false,
              targetBefore: null,
            }
          : category,
      ),
    })),
  };
}

/** Shows a category's target snoozed this month, or awake again, straight away. What it then asks for comes from the server. */
export function snoozeInBudget(budget: BudgetMonth, categoryId: string, snoozed: boolean): BudgetMonth {
  return {
    ...budget,
    groups: budget.groups.map((group) => ({
      ...group,
      categories: group.categories.map((category) => (category.id === categoryId ? { ...category, targetSnoozed: snoozed } : category)),
    })),
  };
}

/** Shows assigned money moving between two categories straight away. */
export function moveInBudget(budget: BudgetMonth, move: { fromCategoryId: string; toCategoryId: string; amount: number }): BudgetMonth {
  const assigned = (id: string) => budget.groups.flatMap((group) => group.categories).find((category) => category.id === id)?.assigned ?? 0;
  const taken = assignInBudget(budget, move.fromCategoryId, assigned(move.fromCategoryId) - move.amount);
  return assignInBudget(taken, move.toCategoryId, assigned(move.toCategoryId) + move.amount);
}

/**
 * The groups as the budget lists them: without hidden categories, whatever
 * they hold, and with totals that add up to the rows shown. A group with
 * nothing but hidden categories goes too; one with no categories yet stays.
 */
export function shownGroups(groups: BudgetGroupLine[]): BudgetGroupLine[] {
  return groups.flatMap((group) => {
    const categories = group.categories.filter((category) => !category.hidden);
    if (categories.length === 0 && group.categories.length > 0) return [];
    const total = (of: 'assigned' | 'activity' | 'available') => categories.reduce((sum, category) => sum + category[of], 0);
    return [{ ...group, categories, assigned: total('assigned'), activity: total('activity'), available: total('available') }];
  });
}

/**
 * How much more a category that holds some money needs to be fully funded
 * for the month: to meet its target, or to cover the scheduled payments
 * still to come, on either side of pay day. Money that's still for an
 * earlier month doesn't count. 0 when it's fully funded, or holds nothing.
 */
export function partlyFundedBy(category: BudgetCategoryLine, month: string): number {
  if (category.available <= 0) return 0;
  // A month that's over has no bills still to come.
  const toBills = month < currentMonth() ? 0 : billsShort(category.scheduled, category.available - (category.leftoverNotCounted ?? 0));
  return Math.max(targetToGo(category), toBills);
}

function AvailableTag({ category, month }: { category: BudgetCategoryLine; month: string }) {
  const needs = partlyFundedBy(category, month);
  return (
    <Tag
      color={category.available < 0 ? 'red' : needs > 0 ? 'gold' : category.available > 0 ? 'green' : 'default'}
      title={needs > 0 ? `Partly funded: needs ${money(needs)} more` : undefined}
      data-testid="available"
      style={{ marginInlineEnd: 0, fontSize: 14, padding: '2px 8px', cursor: 'pointer' }}
    >
      {money(category.available)}
    </Tag>
  );
}

/** A small button on a row, kept out of the way until the row is pointed at where there's a mouse. */
function RowTool({ label, icon, disabled, onClick }: { label: string; icon: ReactNode; disabled: boolean; onClick: () => void }) {
  return (
    <span className="row-tool">
      <Button type="text" size="small" icon={icon} aria-label={label} title={label} disabled={disabled} onClick={onClick} />
    </span>
  );
}

function GroupRows({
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
  /** The category list, once it has loaded: nothing can be edited before. */
  list: CategoriesData | undefined;
  onEdit: (editing: Editing) => void;
  expanded: boolean;
  /** Expands or collapses the group. Missing while searching, when every group shown is expanded. */
  onToggle?: () => void;
  /** The categories ticked, to total up. */
  ticked: ReadonlySet<string>;
  onTick: (ids: readonly string[], on: boolean) => void;
}) {
  const ids = group.categories.map((category) => category.id);
  const count = ids.filter((id) => ticked.has(id)).length;
  const allTicked = count > 0 && count === ids.length;
  const assign = useOptimistic({
    mutationFn: (input: { categoryId: string; amount: number }) =>
      unwrap(
        client.budget[':month'].categories[':id'].$put({
          param: { month, id: input.categoryId },
          json: { amount: input.amount },
        }),
      ),
    // Later months carry the change forward, so every month is refreshed.
    affects: [['budget']],
    update: (queryClient, { categoryId, amount }) =>
      queryClient.setQueryData<BudgetMonth>(['budget', month], (budget) => budget && assignInBudget(budget, categoryId, amount)),
  });
  const navigate = useNavigate();
  const panelState = usePanelState();
  const setTarget = useOptimistic({
    mutationFn: (input: { categoryId: string; rule: TargetRule | null }) =>
      unwrap(
        client.budget[':month'].categories[':id'].target.$put({
          param: { month, id: input.categoryId },
          json: input.rule ?? { amount: null },
        }),
      ),
    // A target carries on into later months, so every month is refreshed.
    affects: [['budget']],
    update: (queryClient, { categoryId, rule }) =>
      queryClient.setQueryData<BudgetMonth>(['budget', month], (budget) => budget && targetInBudget(budget, categoryId, rule)),
  });
  const resetTarget = useOptimistic({
    mutationFn: (input: { categoryId: string; before: TargetRule }) =>
      unwrap(client.budget[':month'].categories[':id'].target.$delete({ param: { month, id: input.categoryId } })),
    affects: [['budget']],
    update: (queryClient, { categoryId, before }) =>
      queryClient.setQueryData<BudgetMonth>(['budget', month], (budget) => budget && resetTargetInBudget(budget, categoryId, before)),
  });
  const snooze = useOptimistic({
    mutationFn: (input: { categoryId: string; snoozed: boolean }) =>
      unwrap(
        client.budget[':month'].categories[':id'].target.snooze.$put({
          param: { month, id: input.categoryId },
          json: { snoozed: input.snoozed },
        }),
      ),
    // A longer target asks the other months for more or less, so every month is refreshed.
    affects: [['budget']],
    update: (queryClient, { categoryId, snoozed }) =>
      queryClient.setQueryData<BudgetMonth>(['budget', month], (budget) => budget && snoozeInBudget(budget, categoryId, snoozed)),
  });
  const saved = list?.groups.find((candidate) => candidate.id === group.id && !isUnsaved(candidate.id));
  const savedCategory = (id: string) => list?.categories.find((candidate) => candidate.id === id && !isUnsaved(id));
  // While searching, some of what an item would be moved past isn't shown.
  const fixed = !onToggle;
  return (
    <SortableBody id={group.id}>
      <tr
        className="app-table-group"
        data-testid={`group-${group.name}`}
        {...(ids.length > 0 &&
          pressableRow(() => {
            onTick(ids, !allTicked);
          }))}
      >
        <td>
          <Flex gap={8} align="center">
            <span className="row-tool row-move">
              <DragHandle name={group.name} disabled={fixed || !saved} />
            </span>
            <Checkbox
              className="category-tick"
              aria-label={`Select all of ${group.name}`}
              disabled={ids.length === 0}
              checked={allTicked}
              indeterminate={count > 0 && !allTicked}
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
                  <DragHandle name={category.name} disabled={fixed || !savedCategory(category.id)} />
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
                    {/* Its transactions this month. */}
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
                        setTarget.mutate({ categoryId: category.id, rule });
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

/** What the page is asking you to confirm. */
type Confirming = 'rebudget' | 'assigned' | 'available';

export function BudgetPage() {
  const params = useParams();
  const navigate = useNavigate();
  const month = params.month ?? currentMonth();
  const budget = useBudget(month);
  const queryClient = useQueryClient();
  // Have the months either side ready, so stepping between months is instant.
  useEffect(() => {
    for (const delta of [-1, 1]) void queryClient.prefetchQuery(queries.budget(addMonths(month, delta)));
  }, [month, queryClient]);

  const go = (delta: number) => navigate(`/budget/${addMonths(month, delta)}`);
  const auto = useAutoBudget();
  const rebudget = useRebudget();
  const reset = useOptimistic({
    mutationFn: () => unwrap(client.budget[':month'].reset.$post({ param: { month } })),
    // Later months carry the change forward.
    affects: [['budget']],
    update: (queryClient) =>
      queryClient.setQueryData<BudgetMonth>(
        ['budget', month],
        (current) =>
          current &&
          current.groups.flatMap((group) => group.categories).reduce((next, category) => assignInBudget(next, category.id, 0), current),
      ),
  });

  const resetAvailable = useOptimistic({
    mutationFn: () => unwrap(client.budget[':month']['reset-available'].$post({ param: { month } })),
    affects: [['budget']],
    update: (queryClient) =>
      queryClient.setQueryData<BudgetMonth>(
        ['budget', month],
        (current) =>
          current &&
          current.groups
            .flatMap((group) => group.categories)
            .filter((category) => category.available !== 0)
            .reduce((next, category) => assignInBudget(next, category.id, category.assigned - category.available), current),
      ),
  });

  // Hidden categories count too: their overspending comes out of next month all the same.
  const overspent = (budget.data?.groups ?? [])
    .flatMap((group) => group.categories)
    .reduce((total, category) => total + Math.max(-category.available, 0), 0);

  const [collapsed, toggleGroup] = useCollapsedGroups();
  const [search, setSearch] = useState('');
  const searching = search.trim() !== '';
  const visible = shownGroups(budget.data?.groups ?? []);
  const found = searchGroups(visible, search);
  const { ticked, tick, clear } = useTicked();

  const list = useCategories().data;
  const edits = useCategoryEdits();
  const [editing, setEditing] = useState<Editing | null>(null);
  const hiddenCount = list?.categories.filter((category) => category.hidden).length ?? 0;
  const lines = new Map(visible.flatMap((group) => group.categories).map((category) => [category.id, category]));
  const lanes: Lane[] = found.map((group) => ({ id: group.id, items: group.categories.map((category) => category.id) }));
  // Nothing has a handle to be moved by until the category list has loaded.
  const reorderGroups = (order: string[]) => {
    const all = sorted(list!.groups).map((group) => group.id);
    edits.reorderGroups.mutate(fillShown(all, order).filter((id) => !isUnsaved(id)));
  };
  // Whatever the search shows or a collapsed group doesn't, all that's ticked counts.
  const chosen = visible.flatMap((group) => group.categories).filter((category) => ticked.has(category.id));

  const [confirming, setConfirming] = useState<Confirming | null>(null);
  const confirm = {
    rebudget: {
      title: `Re-budget ${formatMonth(currentMonth())}?`,
      description:
        'Puts the money not yet spent back in Ready to Assign and covers any overspending from it, then runs auto budget to share it out again.',
      okText: 'Re-budget',
      run: () => {
        rebudget.mutate(currentMonth());
      },
    },
    assigned: {
      title: `Put everything assigned in ${formatMonth(month)} back in Ready to Assign?`,
      description: null,
      okText: 'Reset',
      run: () => {
        reset.mutate();
      },
    },
    available: {
      title: `Put everything available in ${formatMonth(month)} back in Ready to Assign?`,
      description:
        'Every category is left with nothing available. Money not yet spent goes back to Ready to Assign, and any overspending is taken out of it.',
      okText: 'Reset',
      run: () => {
        resetAvailable.mutate();
      },
    },
  }[confirming ?? 'rebudget'];

  return (
    <Flex vertical gap={16}>
      <Flex justify="space-between" align="center" gap={12} wrap>
        <Flex gap={8} align="center">
          <Button icon={<LeftOutlined aria-hidden />} aria-label="Previous month" onClick={() => go(-1)} />
          <Typography.Title level={2} style={{ margin: 0, minWidth: 220, textAlign: 'center' }}>
            {formatMonth(month)}
          </Typography.Title>
          <Button icon={<RightOutlined aria-hidden />} aria-label="Next month" onClick={() => go(1)} />
        </Flex>
        {budget.data && <ReadyToAssign amount={budget.data.readyToAssign} />}
      </Flex>
      <Flex justify="space-between" align="center" gap={8} wrap data-testid="budget-actions">
        <Flex gap={8} align="center" wrap>
          <Button
            icon={<SyncOutlined aria-hidden />}
            loading={rebudget.isPending}
            disabled={auto.isPending}
            onClick={() => {
              setConfirming('rebudget');
            }}
            title="Resets what’s available this month, then runs auto budget"
          >
            Re-budget
          </Button>
          <Button
            icon={<ThunderboltOutlined aria-hidden />}
            loading={auto.isPending}
            disabled={rebudget.isPending}
            onClick={() => {
              auto.mutate();
            }}
            title="Funds scheduled payments, then targets, one pay period at a time until the money runs out"
          >
            Auto budget
          </Button>
          <Dropdown
            trigger={['click']}
            menu={{
              items: [
                {
                  key: 'assigned',
                  label: 'Reset assigned',
                  onClick: () => {
                    setConfirming('assigned');
                  },
                },
                {
                  key: 'available',
                  label: 'Reset available',
                  onClick: () => {
                    setConfirming('available');
                  },
                },
              ],
            }}
          >
            <Button icon={<UndoOutlined aria-hidden />} aria-label="Reset">
              <span className="hide-narrow">Reset</span>
              <DownOutlined aria-hidden style={{ fontSize: 10 }} />
            </Button>
          </Dropdown>
        </Flex>
        <Link to="/history?show=auto">What auto budget did</Link>
      </Flex>
      <ConfirmPanel
        open={confirming !== null}
        title={confirm.title}
        confirmText={confirm.okText}
        cancelText="Keep"
        onConfirm={confirm.run}
        onClose={() => {
          setConfirming(null);
        }}
      >
        {confirm.description}
      </ConfirmPanel>

      {budget.isPending && <Spin />}
      {budget.error && <Alert type="error" title={budget.error.message} />}

      {budget.data && (
        <>
          {budget.data.overspentLastMonth > 0 && (
            <Alert
              type="warning"
              title={`You overspent by ${money(budget.data.overspentLastMonth)} last month. It has been taken out of Ready to Assign.`}
            />
          )}
          {overspent > 0 && month >= currentMonth() && (
            <Alert
              type="warning"
              title={`You’ve overspent by ${money(overspent)} this month. Cover it from another category, or it comes out of Ready to Assign in ${formatMonth(addMonths(month, 1))}.`}
            />
          )}
          {budget.data.uncategorised > 0 && (
            <Alert
              type="info"
              title={
                <>
                  {budget.data.uncategorised} transaction{budget.data.uncategorised === 1 ? '' : 's'} this month{' '}
                  {budget.data.uncategorised === 1 ? 'needs' : 'need'} a category.{' '}
                  <Link to={searchLink(`category = none and month = ${month}`)}>Categorise them</Link>
                </>
              }
            />
          )}
          {visible.length > 0 && (
            <Input
              placeholder="Search categories"
              aria-label="Search categories"
              prefix={<SearchOutlined aria-hidden />}
              value={search}
              onChange={(event) => {
                setSearch(event.currentTarget.value);
              }}
              allowClear
            />
          )}
          <Flex gap={16} align="flex-start" wrap={false} className="budget-with-summary">
            <div className="app-table-wrap" style={{ flex: 1, minWidth: 0 }}>
              <SortableLanes
                lanes={lanes}
                onReorderLanes={reorderGroups}
                onMoveItem={(id, moved) => {
                  edits.moveCategory.mutate(moveAmongShown(list!, id, moved));
                }}
                overlay={(id) => (
                  <div className="drag-overlay">
                    <HolderOutlined aria-hidden />
                    {lines.get(id)!.name}
                  </div>
                )}
              >
                {(shown) => (
                  <table className="app-table budget-table">
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th className="num">Assigned</th>
                        <th className="num hide-narrow">Activity</th>
                        <th className="num">Available</th>
                      </tr>
                    </thead>
                    {found.map((group, index) => (
                      <GroupRows
                        key={group.id}
                        month={month}
                        group={{
                          ...group,
                          categories: shown[index]!.items.map((id) => lines.get(id)).filter((line) => line !== undefined),
                        }}
                        list={list}
                        onEdit={setEditing}
                        expanded={searching || !collapsed.has(group.id)}
                        onToggle={
                          searching
                            ? undefined
                            : () => {
                                toggleGroup(group.id);
                              }
                        }
                        ticked={ticked}
                        onTick={tick}
                      />
                    ))}
                  </table>
                )}
              </SortableLanes>
            </div>
            {chosen.length > 0 && <CategorySummary categories={chosen} onClear={clear} />}
          </Flex>
          {searching && found.length === 0 && <Muted>No categories match.</Muted>}
          {budget.data.groups.length === 0 && <Muted>Start by adding a category group, such as “Bills” or “Everyday spending”.</Muted>}
          <Flex gap={8} align="center" wrap>
            <Button
              icon={<PlusOutlined aria-hidden />}
              disabled={!list}
              onClick={() => {
                setEditing({ kind: 'new-group' });
              }}
            >
              Add group
            </Button>
            {hiddenCount > 0 && (
              <Button
                type="text"
                icon={<EyeInvisibleOutlined aria-hidden />}
                onClick={() => {
                  setEditing({ kind: 'hidden' });
                }}
              >
                Hidden categories ({hiddenCount})
              </Button>
            )}
          </Flex>
          {list && (
            <CategoryEditor
              data={list}
              edits={edits}
              editing={editing}
              onClose={() => {
                setEditing(null);
              }}
            />
          )}
        </>
      )}
    </Flex>
  );
}
