import { useParams, useNavigate, Link } from 'react-router';
import { currentMonth, addMonths, type BudgetMonth, formatMonth } from '@budget/core';
import { useBudget, useCategories } from '../../queries/use-queries.ts';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { queries } from '../../queries/queries.ts';
import { useAutoBudget, useRebudget } from '../../auto-budget/useAutoBudget.ts';
import { useOptimistic } from '../../queries/useOptimistic.ts';
import { unwrap } from '../../api/unwrap.ts';
import { client } from '../../api/client.ts';
import { assignInBudget } from '../../budget/assign-in-budget.ts';
import { useCollapsedGroups } from '../../budget/useCollapsedGroups.ts';
import { shownGroups } from '../../budget/shown-groups.ts';
import { searchGroups } from '../../budget/budget-groups.ts';
import { useTicked } from '../../budget/useTicked.ts';
import { useCategoryEdits } from '../../budget/useCategoryEdits.ts';
import type { Editing } from '../../components/CategoryEditor/types.ts';
import { type Lane, fillShown } from '../../components/Sortable/lanes.ts';
import { sorted } from '../../budget/arrange-budget.ts';
import { isUnsaved } from '../../cache/temporary-id.ts';
import { Flex, Button, Typography, Dropdown, Spin, Alert, Input } from 'antd';
import {
  LeftOutlined,
  RightOutlined,
  SyncOutlined,
  ThunderboltOutlined,
  UndoOutlined,
  DownOutlined,
  SearchOutlined,
  HolderOutlined,
  PlusOutlined,
  EyeInvisibleOutlined,
} from '@ant-design/icons';
import { ReadyToAssign } from './ReadyToAssign/ReadyToAssign.tsx';
import { ConfirmPanel } from '../../components/ConfirmPanel/ConfirmPanel.tsx';
import { money } from '../../lib/format.ts';
import { searchLink } from '../../lib/search-link.ts';
import { SortableLanes } from '../../components/Sortable/SortableLanes/SortableLanes.tsx';
import { moveAmongShown } from '../../budget/move-among-shown.ts';
import { GroupRows } from './GroupRows/GroupRows.tsx';
import { CategorySummary } from '../../components/CategorySummary/CategorySummary.tsx';
import { Muted } from '../../components/Muted/Muted.tsx';
import { CategoryEditor } from '../../components/CategoryEditor/CategoryEditor.tsx';

export function BudgetPage() {
  type Confirming = 'rebudget' | 'assigned' | 'available';
  const parameters = useParams();
  const navigate = useNavigate();
  const month = parameters['month'] ?? currentMonth();
  const budget = useBudget(month);
  const queryClient = useQueryClient();
  useEffect(() => {
    for (const delta of [-1, 1]) void queryClient.prefetchQuery(queries.budget(addMonths(month, delta)));
  }, [month, queryClient]);

  const go = (delta: number) => navigate(`/budget/${addMonths(month, delta)}`);
  const auto = useAutoBudget();
  const rebudget = useRebudget();
  const reset = useOptimistic({
    mutationFn: () => unwrap(client.budget[':month'].reset.$post({ param: { month } })),
    affects: [['budget']],
    update: (queryClient) =>
      queryClient.setQueryData<BudgetMonth>(
        ['budget', month],
        (current) =>
          current &&
          current.groups
            .flatMap((group) => group.categories)
            .reduce((next, category) => assignInBudget({ budget: next, categoryId: category.id, amount: 0 }), current),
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
            .reduce(
              (next, category) => assignInBudget({ budget: next, categoryId: category.id, amount: category.assigned - category.available }),
              current,
            ),
      ),
  });

  const overspent = (budget.data?.groups ?? [])
    .flatMap((group) => group.categories)
    .reduce((total, category) => total + Math.max(-category.available, 0), 0);

  const [collapsed, toggleGroup] = useCollapsedGroups();
  const [search, setSearch] = useState('');
  const isSearching = search.trim() !== '';
  const visible = shownGroups(budget.data?.groups ?? []);
  const found = searchGroups(visible, search);
  const { ticked, tick, clear } = useTicked();

  const list = useCategories().data;
  const edits = useCategoryEdits();
  const [editing, setEditing] = useState<Editing | null>(null);
  const hiddenCount = list?.categories.filter((category) => category.hidden).length ?? 0;
  const lines = new Map(visible.flatMap((group) => group.categories).map((category) => [category.id, category]));
  const lanes: Lane[] = found.map((group) => ({ id: group.id, items: group.categories.map((category) => category.id) }));
  const reorderGroups = (order: string[]) => {
    const all = sorted(list!.groups).map((group) => group.id);
    edits.reorderGroups.mutate(fillShown(all, order).filter((id) => !isUnsaved(id)));
  };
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
                  edits.moveCategory.mutate(moveAmongShown({ categoriesData: list!, id, shown: moved }));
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
                          categories: shown
                            .at(index)!
                            .items.map((id) => lines.get(id))
                            .filter((line) => line !== undefined),
                        }}
                        list={list}
                        onEdit={setEditing}
                        expanded={isSearching || !collapsed.has(group.id)}
                        onToggle={
                          isSearching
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
          {isSearching && found.length === 0 && <Muted>No categories match.</Muted>}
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
