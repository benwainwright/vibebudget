import { Loading } from '#src/components/core/Loading.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Button, Flex } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { SummaryLine } from './SummaryLine.tsx';
import { useBudgetSummary } from './useBudgetSummary.ts';

export interface BudgetSummaryProperties {
  readonly categories: readonly string[] | undefined;
  readonly hasFailed: boolean;
  readonly onChoose: () => void;
}

export function BudgetSummary({ categories, hasFailed, onChoose }: BudgetSummaryProperties) {
  const { error, isLoading, lines, paces } = useBudgetSummary(categories ?? []);
  if (categories?.length === 0) {
    return (
      <Flex vertical gap={8} align="start">
        <Muted>Choose the categories to keep an eye on here.</Muted>
        <Button onClick={onChoose}>Choose categories</Button>
      </Flex>
    );
  }
  if (hasFailed || error) {
    return <LoadFailed what="your budget" />;
  }
  if (isLoading || !categories) {
    return <Loading rows={2} />;
  }
  return (
    <Flex vertical gap={8} data-testid="budget-summary">
      {lines.map((line) => (
        <SummaryLine key={line.id} line={line} pace={paces.get(line.id)} />
      ))}
    </Flex>
  );
}
