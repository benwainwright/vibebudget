import { type Month, type BudgetCategoryLine, formatMonth } from '@budget/core';
import { money } from '../../lib/format.ts';
import { Popover, Flex, Typography } from 'antd';
import { ActivityList } from './ActivityList/ActivityList.tsx';
import { PlainButton } from '../PlainButton/PlainButton.tsx';

interface CategoryActivityProperties {
  readonly month: Month;
  readonly category: BudgetCategoryLine;
  readonly disabled: boolean;
}

export function CategoryActivity({ month, category, disabled }: CategoryActivityProperties) {
  const amount = money(category.activity);
  return (
    <Popover
      trigger="click"
      placement="bottomRight"
      destroyOnHidden
      content={
        <Flex vertical gap={8} style={{ maxWidth: 520 }}>
          <Typography.Text strong>
            Activity in {category.name}, {formatMonth(month)}
          </Typography.Text>
          <ActivityList month={month} category={category} />
        </Flex>
      }
    >
      <PlainButton
        disabled={disabled}
        aria-label={`What makes up activity in ${category.name}: ${amount}`}
        style={{ textDecoration: 'underline dotted' }}
      >
        {amount}
      </PlainButton>
    </Popover>
  );
}
