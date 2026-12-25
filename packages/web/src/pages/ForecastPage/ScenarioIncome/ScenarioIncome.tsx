import type { Change } from '../ScenarioCell/ScenarioCell.tsx';
import {
  type RecurringTransaction,
  monthRange,
  monthOf,
  addMonths,
  INCOME_CATEGORY_ID,
  stopSchedule,
  restoreSchedule,
  scenarioId,
  removePayment,
} from '@budget/core';
import { useState } from 'react';
import type { EditedPayment } from '../ScenarioPaymentForm/ScenarioPaymentForm.tsx';
import { isIncome, blankPayment, standIn } from '../scenario/scenario.ts';
import { nextIn } from '../scenario/next-in.ts';
import { Flex, Button } from 'antd';
import { CardTitle } from '../../../components/CardTitle/CardTitle.tsx';
import { PlusOutlined } from '@ant-design/icons';
import { Muted } from '../../../components/Muted/Muted.tsx';
import { Income } from './Income/Income.tsx';
import { frequencyLabel } from '../../../lib/labels.ts';
import { formatDate } from '../../../lib/format.ts';
import { PaymentPanel } from '../PaymentPanel/PaymentPanel.tsx';

const AHEAD_MONTHS = 60;

export function ScenarioIncome({ base, overlay, applied, onChange }: Change & { applied: readonly RecurringTransaction[] }) {
  const [edited, setEdited] = useState<EditedPayment | null>(null);
  const { today } = base;
  const months = monthRange(monthOf(today), addMonths(monthOf(today), AHEAD_MONTHS));
  const edit = (fields: Pick<EditedPayment, 'payment' | 'replaces'>) => {
    setEdited({ kind: 'income', month: null, target: null, ...fields });
  };
  const real = base.recurring.filter(isIncome).flatMap((schedule) => {
    const next = nextIn({ schedule, months, today });
    if (!next) return [];
    const stop = overlay.stopped.find((each) => each.recurringId === schedule.id);
    const left = nextIn({ schedule: applied.find((each) => each.id === schedule.id) as RecurringTransaction, months, today });
    const isReplaced = overlay.payments.some((payment) => payment.recurringId === schedule.id);
    return isReplaced && !left ? [] : [{ schedule, next, stop, left }];
  });
  const own = overlay.payments.filter((payment) => payment.amount > 0);
  return (
    <Flex vertical gap={8}>
      <Flex align="center" gap={12} wrap>
        <CardTitle>Income</CardTitle>
        <Button
          size="small"
          icon={<PlusOutlined aria-hidden />}
          onClick={() => {
            edit({ payment: blankPayment({ date: today, categoryId: INCOME_CATEGORY_ID }), replaces: null });
          }}
        >
          Add income
        </Button>
      </Flex>
      {real.length + own.length === 0 && <Muted>No income is scheduled.</Muted>}
      <div className="scenario-incomes">
        {real.map(({ schedule, next, stop, left }) => (
          <Income
            key={schedule.id}
            name={schedule.name}
            amount={schedule.amount}
            detail={
              stop
                ? left
                  ? `${frequencyLabel(schedule.frequency)}, until ${formatDate(stop.from)}`
                  : 'Removed'
                : `${frequencyLabel(schedule.frequency)}, next on ${formatDate(next.date)}`
            }
            gone={stop !== undefined && !left}
            onEdit={
              stop
                ? undefined
                : () => {
                    edit({ payment: standIn({ schedule, paymentChange: next, today }), replaces: schedule });
                  }
            }
            onRemove={
              stop
                ? undefined
                : () => {
                    onChange(stopSchedule({ overlay, schedule, month: null }));
                  }
            }
            onPutBack={
              stop
                ? () => {
                    onChange(restoreSchedule(overlay, schedule.id));
                  }
                : undefined
            }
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
