import type { BudgetCategoryLine } from '@budget/core';
import { Flex, Typography } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';
import { Amount } from '#src/components/domain/money/Amount.tsx';

interface SummaryLineProperties {
  readonly line: BudgetCategoryLine;
}

export function SummaryLine({ line }: SummaryLineProperties) {
  return (
    <Flex justify="space-between" gap={8} align="center" data-testid={`summary-${line.name}`}>
      <Flex vertical>
        <Typography.Text>{line.name}</Typography.Text>
        {line.target !== null && (
          <Muted small>
            {formatMoneyAmount(line.targetFunded)} of {formatMoneyAmount(line.target)} target
          </Muted>
        )}
      </Flex>
      <Amount value={line.available} strong />
    </Flex>
  );
}
