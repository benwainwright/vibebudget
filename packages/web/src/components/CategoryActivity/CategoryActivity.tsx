import { type Month, type BudgetCategoryLine, formatMonth } from '@budget/core';
import { money } from '#src/lib/format.ts';
import { Flex, Typography } from 'antd';
import { ActivityList } from './ActivityList.tsx';
import { ButtonWithPopover } from '#src/components/ButtonWithPopover/ButtonWithPopover.tsx';

interface CategoryActivityProperties {
  readonly month: Month;
  readonly category: BudgetCategoryLine;
  readonly disabled: boolean;
}

export function CategoryActivity({ month, category, disabled }: CategoryActivityProperties) {
  const amount = money(category.activity);
  return (
    <ButtonWithPopover
      disabled={disabled}
      aria-label={`What makes up activity in ${category.name}: ${amount}`}
      style={{ textDecoration: 'underline dotted' }}
      opens={{
        placement: 'bottomRight',
        destroyOnHidden: true,
        content: (
          <Flex vertical gap={8} style={{ maxWidth: 520 }}>
            <Typography.Text strong>
              Activity in {category.name}, {formatMonth(month)}
            </Typography.Text>
            <ActivityList month={month} category={category} />
          </Flex>
        ),
      }}
    >
      {amount}
    </ButtonWithPopover>
  );
}
