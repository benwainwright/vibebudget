import { RealIncome } from './RealIncome/RealIncome.tsx';
import { AddIncome } from './AddIncome/AddIncome.tsx';
import type { Change } from '../ScenarioCell/ScenarioCell.tsx';
import { type RecurringTransaction, restoreSchedule, scenarioId, removePayment } from '@budget/core';

import { nextIn } from '../scenario/next-in.ts';
import { Flex } from 'antd';
import { CardTitle } from '../../../components/CardTitle/CardTitle.tsx';

import { Muted } from '../../../components/Muted/Muted.tsx';
import { Income } from './Income/Income.tsx';
import { frequencyLabel } from '../../../lib/labels.ts';
import { formatDate } from '../../../lib/format.ts';
import { PaymentPanel } from '../PaymentPanel/PaymentPanel.tsx';
import { useScenarioIncome } from './useScenarioIncome.ts';

export interface ScenarioIncomeProperties extends Change {
  readonly applied: readonly RecurringTransaction[];
}

export function ScenarioIncome({ base, overlay, applied, onChange }: ScenarioIncomeProperties) {
  const { edited, setEdited, today, months, edit, real, own } = useScenarioIncome({ base, overlay, applied });
  return (
    <Flex vertical gap={8}>
      <Flex align="center" gap={12} wrap>
        <CardTitle>Income</CardTitle>
        <AddIncome edit={edit} today={today} />
      </Flex>
      {real.length + own.length === 0 && <Muted>No income is scheduled.</Muted>}
      <div className="scenario-incomes">
        {real.map(({ schedule, next, stop, left }) => (
          <RealIncome
            key={schedule.id}
            edit={edit}
            today={today}
            onChange={onChange}
            overlay={overlay}
            schedule={schedule}
            stop={stop}
            left={left}
            next={next}
          />
        ))}
        {own.map((payment) => {
          const { id, name, amount, frequency, recurringId } = payment;
          const next = nextIn({ schedule: applied.find((each) => each.id === scenarioId(payment)) as RecurringTransaction, months, today });
          return (
            <Income
              key={id}
              name={name}
              amount={amount}
              changed
              detail={next ? `${frequencyLabel(frequency)}, from ${formatDate(next.date)}` : 'Nothing more to come'}
              onEdit={() => {
                edit({ payment, replaces: base.recurring.find((each) => each.id === recurringId) ?? null });
              }}
              onRemove={() => {
                onChange(removePayment(overlay, id));
              }}
              onPutBack={
                recurringId === null
                  ? undefined
                  : () => {
                      onChange(restoreSchedule(overlay, recurringId));
                    }
              }
            />
          );
        })}
      </div>
      <PaymentPanel
        edited={edited}
        base={base}
        overlay={overlay}
        onChange={onChange}
        onClose={() => {
          setEdited(null);
        }}
      />
    </Flex>
  );
}
