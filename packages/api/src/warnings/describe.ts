import {
  describeOverspent,
  type IsoDate,
  type BudgetCategoryLine,
  formatMoney,
  type BillAtRisk,
  type Forecast,
  hasText,
} from '@budget/core';
import type { Warning } from './types.ts';

const list = (names: string[]) =>
  names.length <= 1
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} and ${String(names.at(-1))}`;

const count = ({ amount, one, many }: { amount: number; one: string; many: string }) =>
  `${String(amount)} ${amount === 1 ? one : many}`;

const day = (date: IsoDate) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

export function overspentWarning(over: readonly BudgetCategoryLine[]): Warning {
  const names = over.map((line) => `${line.name} by ${formatMoney({ amount: -line.available })}`);
  return {
    keys: over.map((line) => line.id),
    title: describeOverspent(over.map((line) => line.name)),
    body: `${list(names)}. Tap to cover it.`,
  };
}

export function billsWarning(risks: readonly BillAtRisk[]): Warning {
  const names = risks.map((risk) => `${risk.name} is ${formatMoney({ amount: risk.short })} short`);
  return {
    keys: risks.map((risk) => risk.categoryId),
    title:
      risks.length === 1 ? 'A bill might bounce' : `${String(risks.length)} bills might bounce`,
    body: `${list(names)}. Tap to fund it.`,
  };
}

export function forecastWarning({
  firstShortDay,
  firstEmptyDay,
}: Pick<Forecast, 'firstShortDay' | 'firstEmptyDay'>): Warning {
  const shortDay = firstShortDay === firstEmptyDay ? null : firstShortDay;
  const dipping = hasText(shortDay)
    ? `You’d be using money set aside for longer targets from ${day(shortDay)}. `
    : '';
  const emptying = hasText(firstEmptyDay)
    ? `Your money drops below zero on ${day(firstEmptyDay)}. `
    : '';
  return {
    keys: [
      ...(hasText(shortDay) ? [`set-aside:${shortDay}`] : []),
      ...(hasText(firstEmptyDay) ? [firstEmptyDay] : []),
    ],
    title: hasText(firstEmptyDay)
      ? 'Money is forecast to run out'
      : 'Bills are forecast to need money you set aside',
    body: `${dipping}${emptying}Tap to see the forecast.`,
  };
}

export const uncategorisedWarning = (keys: string[]): Warning => ({
  keys,
  title: `${count({ amount: keys.length, one: 'transaction needs', many: 'transactions need' })} a category`,
  body: 'No rule matched them. Tap to categorise them.',
});
