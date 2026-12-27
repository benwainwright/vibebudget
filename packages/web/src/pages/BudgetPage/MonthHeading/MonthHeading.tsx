import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { type BudgetMonth, formatMonth, type Month } from '@budget/core';
import { Button, Typography } from 'antd';
import type { ReactNode } from 'react';
import { Announced } from '#src/components/core/Announced/Announced.tsx';
import { hasContent } from '#src/lib/has-content.ts';
import { ReadyToAssign } from '#src/pages/BudgetPage/ReadyToAssign/ReadyToAssign.tsx';
import styles from './MonthHeading.module.css';
import { useMonthHeading } from './useMonthHeading.ts';

interface MonthHeadingProperties {
  readonly month: Month;
  readonly budget: BudgetMonth | undefined;
  readonly isOutdated: boolean;
  readonly hasFailed: boolean;
  readonly children?: ReactNode;
}

export function MonthHeading({ month, budget, isOutdated, hasFailed, children }: MonthHeadingProperties) {
  const { goBack, goOn } = useMonthHeading(month);
  return (
    <div className={styles['monthHeading']}>
      <Announced text={formatMonth(month)} />
      <div className={styles['month']}>
        <Button icon={<LeftOutlined aria-hidden />} aria-label="Previous month" onClick={goBack} />
        <Typography.Title level={1} tabIndex={-1}>
          {formatMonth(month)}
        </Typography.Title>
        <Button icon={<RightOutlined aria-hidden />} aria-label="Next month" onClick={goOn} />
      </div>
      {hasContent(children) && <div className={styles['actions']}>{children}</div>}
      <ReadyToAssign amount={budget?.readyToAssign} isOutdated={isOutdated} hasFailed={hasFailed} />
    </div>
  );
}
