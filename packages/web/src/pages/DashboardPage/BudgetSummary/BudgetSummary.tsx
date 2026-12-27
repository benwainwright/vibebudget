import { Loading } from '#src/components/core/Loading.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Button, Flex } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { SummaryLine } from './SummaryLine.tsx';
import { useBudgetSummary } from './useBudgetSummary.ts';

export interface BudgetSummaryProperties {
  readonly categories: readonly string[];
  readonly onChoose: () => void;
}

export function BudgetSummary({ categories, onChoose }: BudgetSummaryProperties) {
  const { error, isLoading, lines } = useBudgetSummary(categories);
  if (categories.length === 0) {
    return (
      <Flex vertical gap={8} align="start">
        <Muted>Choose the categories to keep an eye on here.</Muted>
        <Button onClick={onChoose}>Choose categories</Button>
      </Flex>
    );
  }
  if (error) {
    return <LoadFailed what="your budget" />;
  }
  if (isLoading) {
    return <Loading rows={2} />;
  }
  return (
    <Flex vertical gap={8} data-testid="budget-summary">
      {lines.map((line) => (
        <SummaryLine key={line.id} line={line} />
      ))}
    </Flex>
  );
}
