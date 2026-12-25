import { useBudget } from '../../../queries/use-queries.ts';
import { currentMonth } from '@budget/core';
import { Flex, Button, Alert, Skeleton, Typography } from 'antd';
import { Muted } from '../../../components/Muted/Muted.tsx';
import { money } from '../../../lib/format.ts';
import { Amount } from '../../../components/Amount/Amount.tsx';

export function BudgetSummary({ categories, onChoose }: { categories: readonly string[]; onChoose: () => void }) {
  const budget = useBudget(currentMonth());
  if (categories.length === 0) {
    return (
      <Flex vertical gap={8} align="start">
        <Muted>Choose the categories to keep an eye on here.</Muted>
        <Button onClick={onChoose}>Choose categories</Button>
      </Flex>
    );
  }
  if (budget.error) return <Alert type="error" title={budget.error.message} />;
  if (!budget.data) return <Skeleton active paragraph={{ rows: 2 }} />;
  const lines = new Map(budget.data.groups.flatMap((group) => group.categories).map((line) => [line.id, line]));
  return (
    <Flex vertical gap={8} data-testid="budget-summary">
      {categories.flatMap((id) => {
        const line = lines.get(id);
        if (!line) return [];
        return [
          <Flex key={id} justify="space-between" gap={8} align="center" data-testid={`summary-${line.name}`}>
            <Flex vertical>
              <Typography.Text>{line.name}</Typography.Text>
              {line.target !== null && (
                <Muted small>
                  {money(line.targetFunded)} of {money(line.target)} target
                </Muted>
              )}
            </Flex>
            <Amount value={line.available} strong />
          </Flex>,
        ];
      })}
    </Flex>
  );
}
