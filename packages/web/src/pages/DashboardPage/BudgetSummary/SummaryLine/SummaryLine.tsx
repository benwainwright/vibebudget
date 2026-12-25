import type { BudgetCategoryLine } from '@budget/core';
import { Flex, Typography } from 'antd';
import { Muted } from '../../../../components/Muted/Muted.tsx';
import { money } from '../../../../lib/format.ts';
import { Amount } from '../../../../components/Amount/Amount.tsx';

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
            {money(line.targetFunded)} of {money(line.target)} target
          </Muted>
        )}
      </Flex>
      <Amount value={line.available} strong />
    </Flex>
  );
}
