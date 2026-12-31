import {
  buildPriceKey,
  describeOverspent,
  type BudgetCategoryLine,
  formatMoney,
  type BillAtRisk,
  type Forecast,
  hasText,
  type PriceRise,
} from '@budget/core';
import { formatDayAndMonth } from '#src/day-and-month.ts';
import type { Warning } from './types.ts';

const list = (names: string[]) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${String(names.at(-1))}`);

const count = ({ amount, one, many }: { amount: number; one: string; many: string }) => `${String(amount)} ${amount === 1 ? one : many}`;

export function describeOverspentWarning(over: readonly BudgetCategoryLine[]): Warning {
  const names = over.map((line) => `${line.name} by ${formatMoney({ amount: -line.available })}`);
  return {
    keys: over.map((line) => line.id),
    title: describeOverspent(over.map((line) => line.name)),
    body: `${list(names)}. Tap to cover it.`,
  };
}

export function describeBills(risks: readonly BillAtRisk[]): Warning {
  const names = risks.map((risk) => `${risk.name} is ${formatMoney({ amount: risk.short })} short`);
  return {
    keys: risks.map((risk) => risk.categoryId),
    title: 'Bills at risk',
    body: `${list(names)}. Tap to fund it.`,
  };
}

export function describeForecast({ firstShortDay, firstEmptyDay }: Pick<Forecast, 'firstShortDay' | 'firstEmptyDay'>): Warning {
  const shortDay = firstShortDay === firstEmptyDay ? null : firstShortDay;
  const dipping = hasText(shortDay) ? `You’d be using money set aside for longer targets from ${formatDayAndMonth(shortDay)}. ` : '';
  const emptying = hasText(firstEmptyDay) ? `Your money drops below zero on ${formatDayAndMonth(firstEmptyDay)}. ` : '';
  return {
    keys: [...(hasText(shortDay) ? [`set-aside:${shortDay}`] : []), ...(hasText(firstEmptyDay) ? [firstEmptyDay] : [])],
    title: hasText(firstEmptyDay) ? 'Money runs out' : 'Bills are forecast to need money you set aside',
    body: `${dipping}${emptying}Tap to see the forecast.`,
  };
}

export function describePrices(risen: readonly { id: string; name: string; rise: PriceRise }[]): Warning {
  const names = risen.map(
    ({ name, rise }) => `${name} went from ${formatMoney({ amount: -rise.was })} to ${formatMoney({ amount: -rise.now })}`,
  );
  return {
    keys: risen.map(({ id, rise }) => buildPriceKey(id, rise.now)),
    title: `${count({ amount: risen.length, one: 'payment has', many: 'payments have' })} gone up`,
    body: `${list(names)}. Tap to update ${risen.length === 1 ? 'it' : 'them'}.`,
  };
}

export const describeUncategorised = (keys: string[]): Warning => ({
  keys,
  title: `${count({ amount: keys.length, one: 'transaction needs', many: 'transactions need' })} a category`,
  body: 'No rule matched them. Tap to categorise them.',
});
