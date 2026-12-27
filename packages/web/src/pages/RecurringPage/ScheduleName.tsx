import { hasText, type Category, type RecurringSummary } from '@budget/core';
import { Flex, Tag, Typography } from 'antd';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { QueryText } from '#src/components/domain/rules/QueryText/QueryText.tsx';
import { categoryName, frequencyLabel } from '#src/lib/labels.ts';

interface ScheduleNameProperties {
  readonly series: RecurringSummary;
  readonly categories: Category[];
  readonly isPhone: boolean;
}

export function ScheduleName({ series, categories, isPhone }: ScheduleNameProperties) {
  const { categoryId } = series;
  return (
    <>
      <Flex gap={6} align="center" wrap>
        <Typography.Text strong>{series.name}</Typography.Text>
        <Tag>{frequencyLabel(series.frequency)}</Tag>
        {series.isSalary && <Tag color="green">Salary</Tag>}
        {series.amount !== null && <Amount value={series.amount} />}
        {hasText(categoryId) && <Tag color="blue">{categoryName({ categoryId, categories })}</Tag>}
      </Flex>
      {!isPhone && (
        <div>
          <QueryText query={series.query} />
        </div>
      )}
    </>
  );
}
