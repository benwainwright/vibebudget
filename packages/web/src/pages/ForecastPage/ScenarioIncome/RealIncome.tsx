import { restoreSchedule, stopSchedule } from '@budget/core';
import { formatDate } from '#src/lib/format.ts';
import { frequencyLabel } from '#src/lib/labels.ts';
import { standIn } from '#src/pages/ForecastPage/scenario/scenario.ts';
import { Income } from './Income/Income.tsx';
import type { ScenarioIncomeProperties } from './ScenarioIncome.tsx';
import type { ComingIncome, useScenarioIncome } from './useScenarioIncome.ts';

interface RealIncomeProperties
  extends
    Pick<ReturnType<typeof useScenarioIncome>, 'edit' | 'today'>,
    Pick<ScenarioIncomeProperties, 'onChange' | 'overlay'> {
  readonly income: ComingIncome;
}

const describeIncome = ({ schedule, next, stop, isLeft }: ComingIncome): string => {
  if (stop && !isLeft) {
    return 'Deleted';
  }
  const often = frequencyLabel(schedule.frequency);
  return stop
    ? `${often}, until ${formatDate(stop.from)}`
    : `${often}, next on ${formatDate(next.date)}`;
};

export function RealIncome({
  edit,
  today,
  onChange,
  overlay,
  income,
}: Readonly<RealIncomeProperties>) {
  const { schedule, next, stop, isLeft } = income;
  const changes = {
    onEdit: () => {
      edit({ payment: standIn({ schedule, paymentChange: next, today }), replaces: schedule });
    },
    onRemove: () => {
      onChange(stopSchedule({ overlay, schedule, month: null }));
    },
  };
  const undoing = {
    onPutBack: () => {
      onChange(restoreSchedule(overlay, schedule.id));
    },
  };
  return (
    <Income
      name={schedule.name}
      amount={schedule.amount}
      detail={describeIncome(income)}
      gone={stop !== undefined && !isLeft}
      {...(stop ? undoing : changes)}
    />
  );
}
