import { type RecurringTransaction, type PaymentChange, stopSchedule, restoreSchedule } from '@budget/core';
import { Income } from '../Income/Income.tsx';
import { frequencyLabel } from '../../../../lib/labels.ts';
import { formatDate } from '../../../../lib/format.ts';
import { standIn } from '../../scenario/scenario.ts';
import type { useScenarioIncome } from '../useScenarioIncome.ts';
import type { ScenarioIncomeProperties } from '../ScenarioIncome.tsx';

interface RealIncomeProperties
  extends Pick<ReturnType<typeof useScenarioIncome>, 'edit' | 'today'>, Pick<ScenarioIncomeProperties, 'onChange' | 'overlay'> {
  readonly schedule: RecurringTransaction;
  readonly stop: { readonly recurringId: string; readonly from: string } | undefined;
  readonly left: PaymentChange | null;
  readonly next: PaymentChange;
}

export function RealIncome({ edit, today, onChange, overlay, schedule, stop, left, next }: Readonly<RealIncomeProperties>) {
  return (
    <Income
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
  );
}
