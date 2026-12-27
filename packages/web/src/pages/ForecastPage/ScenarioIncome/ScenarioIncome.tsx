import styles from './ScenarioIncome.module.css';
import type { RecurringTransaction } from '@budget/core';
import { Flex } from 'antd';
import { CardTitle } from '#src/components/core/CardTitle.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { PaymentPanel } from '#src/pages/ForecastPage/PaymentPanel.tsx';
import type { Change } from '#src/pages/ForecastPage/ScenarioCell/ScenarioCell.tsx';
import { AddIncome } from './AddIncome.tsx';
import { OwnIncome } from './OwnIncome.tsx';
import { RealIncome } from './RealIncome.tsx';
import { useScenarioIncome } from './useScenarioIncome.ts';

export interface ScenarioIncomeProperties extends Change {
  readonly applied: readonly RecurringTransaction[];
}

export function ScenarioIncome({ base, overlay, applied, onChange }: ScenarioIncomeProperties) {
  const { edited, stopEditing, today, edit, real, own } = useScenarioIncome({
    base,
    overlay,
    applied,
  });
  const scenario = { base, overlay, onChange };
  return (
    <Flex vertical gap={8}>
      <Flex align="center" gap={12} wrap>
        <CardTitle>Income</CardTitle>
        <AddIncome edit={edit} today={today} />
      </Flex>
      {real.length + own.length === 0 && <Muted>No income is scheduled.</Muted>}
      <div className={styles['scenarioIncomes']}>
        {real.map((income) => (
          <RealIncome
            key={income.schedule.id}
            income={income}
            edit={edit}
            today={today}
            {...scenario}
          />
        ))}
        {own.map(({ payment, next }) => (
          <OwnIncome key={payment.id} payment={payment} next={next} edit={edit} {...scenario} />
        ))}
      </div>
      <PaymentPanel edited={edited} {...scenario} onClose={stopEditing} />
    </Flex>
  );
}
