import { computeYearlyAmount, MONTHS_PER_YEAR, sum, type Frequency, type IsoDate, type Minor, type RecurringSummary } from '@budget/core';
import { isInactive } from '#src/lib/inactive-schedule.ts';

interface Cost {
  monthly: Minor;
  yearly: Minor;
}

export interface RegularPayment extends Cost {
  id: string;
  name: string;
  frequency: Frequency;
  each: Minor;
  isLastAmount: boolean;
}

export interface RegularGroup extends Cost {
  payments: RegularPayment[];
}

export interface RegularCosts {
  out: RegularGroup;
  in: RegularGroup;
  left: Cost;
  unknown: string[];
}

const buildCost = (yearly: Minor): Cost => ({ yearly, monthly: Math.round(yearly / MONTHS_PER_YEAR) });

const findUsualAmount = ({ amount, lastAmount }: RecurringSummary): Minor | null => amount ?? lastAmount;

const buildPayment = (series: RecurringSummary, usual: Minor): RegularPayment => {
  const { id, name, frequency, amount } = series;
  const each = Math.abs(usual);
  return { id, name, frequency, each, isLastAmount: amount === null, ...buildCost(computeYearlyAmount({ amount: each, frequency })) };
};

function buildGroup(list: readonly RecurringSummary[], isWanted: (amount: Minor) => boolean): RegularGroup {
  const payments = list
    .flatMap((series) => {
      const usual = findUsualAmount(series);
      return usual !== null && isWanted(usual) ? [buildPayment(series, usual)] : [];
    })
    .toSorted((first, second) => second.yearly - first.yearly);
  return { payments, ...buildCost(sum(payments.map(({ yearly }) => yearly))) };
}

export function listRegularCosts(all: readonly RecurringSummary[], today: IsoDate): RegularCosts {
  const regular = all.filter((series) => series.frequency !== 'once' && !isInactive(series, today));
  const goingOut = buildGroup(regular, (amount) => amount < 0);
  const comingIn = buildGroup(regular, (amount) => amount > 0);
  return {
    out: goingOut,
    in: comingIn,
    left: buildCost(comingIn.yearly - goingOut.yearly),
    unknown: regular.filter((series) => findUsualAmount(series) === null).map(({ name }) => name),
  };
}
