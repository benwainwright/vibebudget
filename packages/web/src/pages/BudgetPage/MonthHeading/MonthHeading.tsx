import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { type BudgetMonth, formatMonth, type Month } from '@budget/core';
import { Button, Flex, Typography } from 'antd';
import { ReadyToAssign } from '#src/pages/BudgetPage/ReadyToAssign/ReadyToAssign.tsx';
import { useMonthHeading } from './useMonthHeading.ts';

interface MonthHeadingProperties {
  readonly month: Month;
  readonly budget: BudgetMonth | undefined;
  readonly isOutdated: boolean;
}

export function MonthHeading({ month, budget, isOutdated }: MonthHeadingProperties) {
  const { goBack, goOn } = useMonthHeading(month);
  return (
    <Flex justify="space-between" align="center" gap={12} wrap>
      <Flex gap={8} align="center">
        <Button icon={<LeftOutlined aria-hidden />} aria-label="Previous month" onClick={goBack} />
        <Typography.Title level={2} style={{ margin: 0, minWidth: 250, textAlign: 'center' }}>
          {formatMonth(month)}
        </Typography.Title>
        <Button icon={<RightOutlined aria-hidden />} aria-label="Next month" onClick={goOn} />
      </Flex>
      <ReadyToAssign amount={budget?.readyToAssign} isOutdated={isOutdated} />
    </Flex>
  );
}
