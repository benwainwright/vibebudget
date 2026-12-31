import { requirePresent } from '#src/lookup.ts';
import { sum, type Minor } from '#src/money.ts';
import { addMonths, type Month } from '#src/month.ts';
import { Ledger } from './ledger.ts';
import type { BudgetInput } from './types.ts';

interface MonthEnd {
  available: ReadonlyMap<string, Minor>;
  overspend: Minor;
  overspendBefore: Minor;
  unspent: Minor;
}

const START: MonthEnd = { available: new Map(), overspend: 0, overspendBefore: 0, unspent: 0 };

function computeNextMonthEnd({ ledger, month, previous }: { ledger: Ledger; month: Month; previous: MonthEnd }): MonthEnd {
  let assigned: Minor = 0;
  let overspend: Minor = 0;
  const available = new Map<string, Minor>();
  for (const id of ledger.categoryIds) {
    const assignedHere = ledger.computeAssignedIn(month, id);
    const balance = Math.max(previous.available.get(id) ?? 0, 0) + assignedHere + ledger.computeActivityIn(month, id);
    available.set(id, balance);
    assigned += assignedHere;
    overspend += Math.min(balance, 0);
  }
  return {
    available,
    overspend,
    overspendBefore: previous.overspendBefore + previous.overspend,
    unspent: previous.unspent + ledger.computeReadyMoneyIn(month) - assigned,
  };
}

export interface MonthBalances {
  available: ReadonlyMap<string, Minor>;
  opening: ReadonlyMap<string, Minor>;
  readyToAssign: Minor;
  overspentLastMonth: Minor;
  overspentEarlier: Minor;
}

const computeOverspentBetween = (ends: ReadonlyMap<Month, MonthEnd>, { from, to }: { from: Month; to: Month }): Minor =>
  0 - sum([...ends].filter(([each]) => each >= from && each < to).map(([, { overspend }]) => overspend));

export function computeBalancesIn({ ledger, month, current }: { ledger: Ledger; month: Month; current: Month }): MonthBalances {
  const ends = new Map<Month, MonthEnd>();
  let previous = START;
  let opening: MonthBalances['opening'] = new Map();
  let beforeMonth = START;
  for (const each of ledger.listTimeline()) {
    if (each === current) {
      opening = previous.available;
    }
    if (each === month) {
      beforeMonth = previous;
    }
    previous = computeNextMonthEnd({ ledger, month: each, previous });
    ends.set(each, previous);
  }
  const { available, overspendBefore } = requirePresent(ends.get(month));
  const unspentFromHere = [...ends].filter(([each]) => each >= month).map(([, end]) => end.unspent);
  return {
    available,
    opening,
    readyToAssign: Math.min(...unspentFromHere) + overspendBefore,
    overspentLastMonth: 0 - beforeMonth.overspend,
    overspentEarlier: computeOverspentBetween(ends, { from: current, to: addMonths(month, -1) }),
  };
}

export const computeMonthBalances = (input: BudgetInput, month: Month): MonthBalances =>
  computeBalancesIn({ ledger: new Ledger(input, month), month, current: month });
