import type { Category, RecurringSummary } from '@budget/core';
import { Flex, Tag, Typography } from 'antd';
import { Amount } from '../../components/Amount.tsx';
import { QueryText } from '../../components/QueryText/QueryText.tsx';
import { categoryName, frequencyLabel } from '../../lib/labels.ts';

interface ScheduleNameProperties {
  readonly series: RecurringSummary;
  readonly categories: Category[];
}

export function ScheduleName({ series, categories }: ScheduleNameProperties) {
  const { categoryId } = series;
  return (
    <>
      <Flex gap={6} align="center" wrap>
        <Typography.Text strong>{series.name}</Typography.Text>
        <Tag>{frequencyLabel(series.frequency)}</Tag>
        {series.isSalary && <Tag color="green">Salary</Tag>}
        {series.amount !== null && <Amount value={series.amount} />}
        {categoryId && <Tag color="blue">{categoryName({ categoryId, categories })}</Tag>}
      </Flex>
      <div>
        <QueryText query={series.query} />
      </div>
    </>
  );
}
