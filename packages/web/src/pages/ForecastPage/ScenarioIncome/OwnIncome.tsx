import {
  removePayment,
  restoreSchedule,
  type PaymentChange,
  type ScenarioPayment,
} from '@budget/core';
import { formatDate } from '#src/lib/format.ts';
import { frequencyLabel } from '#src/lib/labels.ts';
import { Income } from './Income/Income.tsx';
import type { ScenarioIncomeProperties } from './ScenarioIncome.tsx';
import type { useScenarioIncome } from './useScenarioIncome.ts';

interface OwnIncomeProperties
  extends
    Pick<ReturnType<typeof useScenarioIncome>, 'edit'>,
    Pick<ScenarioIncomeProperties, 'base' | 'overlay' | 'onChange'> {
  readonly payment: ScenarioPayment;
  readonly next: PaymentChange | null;
}

export function OwnIncome({
  payment,
  next,
  base,
  overlay,
  edit,
  onChange,
}: Readonly<OwnIncomeProperties>) {
  const { id, name, amount, frequency, recurringId } = payment;
  const putBack = recurringId !== null && {
    onPutBack: () => {
      onChange(restoreSchedule(overlay, recurringId));
    },
  };
  return (
    <Income
      name={name}
      amount={amount}
      changed
      detail={
        next
          ? `${frequencyLabel(frequency)}, from ${formatDate(next.date)}`
          : 'Nothing more to come'
      }
      onEdit={() => {
        edit({ payment, replaces: base.recurring.find((each) => each.id === recurringId) ?? null });
      }}
      onRemove={() => {
        onChange(removePayment(overlay, id));
      }}
      {...putBack}
    />
  );
}
