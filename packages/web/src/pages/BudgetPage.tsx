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
  LeftOutlined,
  RightOutlined,
  SearchOutlined,
  SyncOutlined,
  ThunderboltOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import { Alert, Button, Card, Checkbox, Dropdown, Flex, Input, Modal, Spin, Tag, Typography } from 'antd';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { client, unwrap } from '../api.ts';
import { searchGroups, targetAsks, targetToGo, useCollapsedGroups, useTicked } from '../budgetGroups.ts';
import { CategoryActivity } from '../components/CategoryActivity.tsx';
import { CategorySummary } from '../components/CategorySummary.tsx';
import { MoneyInput } from '../components/MoneyInput.tsx';
import { MoveMoney } from '../components/MoveMoney.tsx';
import { BillsShort, ScheduledPayments } from '../components/ScheduledPayments.tsx';
import { TargetEditor } from '../components/TargetEditor.tsx';
import { TargetProgressBar } from '../components/TargetProgressBar.tsx';
import { money } from '../format.ts';
import { isUnsaved } from '../cache.ts';
import { queries, useAutoBudget, useBudget, useOptimistic, useRebudget } from '../queries.ts';
import { Muted } from '../ui.tsx';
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

function GroupRows({
  month,
  group,
  groups,
  readyToAssign,
  expanded,
  onToggle,
  ticked,
  onTick,
}: {
  month: string;
  group: BudgetGroupLine;
  groups: BudgetGroupLine[];
  readyToAssign: number;
  expanded: boolean;
  /** Expands or collapses the group. Missing while searching, when every group shown is expanded. */
  onToggle?: () => void;
  /** The categories ticked, to total up. */
  ticked: ReadonlySet<string>;
  onTick: (ids: readonly string[], on: boolean) => void;
}) {
  const ids = group.categories.map((category) => category.id);
  const count = ids.filter((id) => ticked.has(id)).length;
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
  const move = useOptimistic({
    mutationFn: (input: { fromCategoryId: string; toCategoryId: string; amount: number }) =>
      unwrap(client.budget[':month'].move.$post({ param: { month }, json: input })),
    affects: [['budget']],
    update: (queryClient, input) =>
      queryClient.setQueryData<BudgetMonth>(['budget', month], (budget) => budget && moveInBudget(budget, input)),
  });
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
  return (
    <>
      <tr className="app-table-group" data-testid={`group-${group.name}`}>
        <td>
          <Flex gap={8} align="center">
            <Checkbox
              className="category-tick"
              aria-label={`Select all of ${group.name}`}
              disabled={ids.length === 0}
              checked={count > 0 && count === ids.length}
              indeterminate={count > 0 && count < ids.length}
              onChange={(event) => onTick(ids, event.target.checked)}
            />
            <button type="button" className="group-toggle" aria-expanded={expanded} disabled={!onToggle} onClick={onToggle}>
              <RightOutlined aria-hidden rotate={expanded ? 90 : 0} />
              {group.name}
            </button>
          </Flex>
        </td>
        <td className="num">{money(group.assigned)}</td>
        <td className="num hide-narrow">{money(group.activity)}</td>
        <td className="num">{money(group.available)}</td>
      </tr>
      {(expanded ? group.categories : []).map((category) => (
        <tr key={category.id} data-testid={`category-${category.name}`}>
          <td>
            <Flex gap={8} align="flex-start">
              <Checkbox
                className="category-tick"
                aria-label={`Select ${category.name}`}
                checked={ticked.has(category.id)}
                onChange={(event) => onTick([category.id], event.target.checked)}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <Flex gap={4} align="center">
                  {/* Its transactions this month. */}
                  <Link to={categoryMonthLink(category.name, month)} aria-label={`Activity in ${category.name}`} className="category-link">
                    {category.name}
                  </Link>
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
                    onSave={(rule) => setTarget.mutate({ categoryId: category.id, rule })}
                    onReset={(before) => resetTarget.mutate({ categoryId: category.id, before })}
                    onSnooze={(snoozed) => snooze.mutate({ categoryId: category.id, snoozed })}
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
              onCommit={(amount) => assign.mutate({ categoryId: category.id, amount })}
            />
          </td>
          <td className="num hide-narrow">
            <CategoryActivity month={month} category={category} disabled={isUnsaved(category.id)} />
          </td>
          <td className="num">
            <Flex vertical gap={4} align="flex-end">
              <MoveMoney
                category={category}
                groups={groups}
                readyToAssign={readyToAssign}
                disabled={isUnsaved(category.id)}
                onMove={(input) => move.mutate(input)}
              >
                <AvailableTag category={category} month={month} />
              </MoveMoney>
              <BillsShort name={category.name} short={category.billsShort} />
            </Flex>
          </td>
        </tr>
      ))}
    </>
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
            .filter((category) => category.available > 0)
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
  // Whatever the search shows or a collapsed group doesn't, all that's ticked counts.
  const chosen = visible.flatMap((group) => group.categories).filter((category) => ticked.has(category.id));

  const [confirming, setConfirming] = useState<Confirming | null>(null);
  const confirm = {
    rebudget: {
      title: `Re-budget ${formatMonth(currentMonth())}?`,
      description: 'Puts the money not yet spent back in Ready to Assign, then runs auto budget to share it out again.',
      okText: 'Re-budget',
      run: () => rebudget.mutate(currentMonth()),
    },
    assigned: {
      title: `Put everything assigned in ${formatMonth(month)} back in Ready to Assign?`,
      description: null,
      okText: 'Reset',
      run: () => reset.mutate(),
    },
    available: {
      title: `Put the money not yet spent in ${formatMonth(month)} back in Ready to Assign?`,
      description: 'What’s been spent stays assigned. Every category is left with nothing available, apart from overspent ones.',
      okText: 'Reset',
      run: () => resetAvailable.mutate(),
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
            onClick={() => setConfirming('rebudget')}
            title="Resets what’s available this month, then runs auto budget"
          >
            Re-budget
          </Button>
          <Button
            icon={<ThunderboltOutlined aria-hidden />}
            loading={auto.isPending}
            disabled={rebudget.isPending}
            onClick={() => auto.mutate()}
            title="Funds scheduled payments, then targets, one pay period at a time until the money runs out"
          >
            Auto budget
          </Button>
          <Dropdown
            trigger={['click']}
            menu={{
              items: [
                { key: 'assigned', label: 'Reset assigned', onClick: () => setConfirming('assigned') },
                { key: 'available', label: 'Reset available', onClick: () => setConfirming('available') },
              ],
            }}
          >
            <Button icon={<UndoOutlined aria-hidden />} aria-label="Reset">
              <span className="hide-narrow">Reset</span>
              <DownOutlined aria-hidden style={{ fontSize: 10 }} />
            </Button>
          </Dropdown>
        </Flex>
        <Link to="/auto-budget">What auto budget did</Link>
      </Flex>
      <Modal
        open={confirming !== null}
        title={confirm.title}
        okText={confirm.okText}
        cancelText="Keep"
        onOk={() => {
          confirm.run();
          setConfirming(null);
        }}
        onCancel={() => setConfirming(null)}
      >
        {confirm.description}
      </Modal>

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
              onChange={(event) => setSearch(event.currentTarget.value)}
              allowClear
            />
          )}
          <Flex gap={16} align="flex-start" wrap={false} className="budget-with-summary">
            <div className="app-table-wrap" style={{ flex: 1, minWidth: 0 }}>
              <table className="app-table">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th className="num">Assigned</th>
                    <th className="num hide-narrow">Activity</th>
                    <th className="num">Available</th>
                  </tr>
                </thead>
                <tbody>
                  {found.map((group) => (
                    <GroupRows
                      key={group.id}
                      month={month}
                      group={group}
                      groups={budget.data.groups}
                      readyToAssign={budget.data.readyToAssign}
                      expanded={searching || !collapsed.has(group.id)}
                      onToggle={searching ? undefined : () => toggleGroup(group.id)}
                      ticked={ticked}
                      onTick={tick}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            {chosen.length > 0 && <CategorySummary categories={chosen} onClear={clear} />}
          </Flex>
          {searching && found.length === 0 && <Muted>No categories match.</Muted>}
          {budget.data.groups.length === 0 && (
            <Muted>
              Start by <Link to="/categories">adding some categories</Link>, such as “Rent” and “Groceries”.
            </Muted>
          )}
          <div>
            <Link to="/categories">Edit categories</Link>
          </div>
        </>
      )}
    </Flex>
  );
}
