import type { Minor } from '../money.ts';
import type { Month } from '../month.ts';
import type { Ledger } from './ledger.ts';

/** How a month ends: what each category has, and what there is to assign. */
interface MonthEnd {
  available: ReadonlyMap<string, Minor>;
  /** What the categories overspent by, as a negative amount. */
  overspend: Minor;
  /** Everything overspent in the months before, as a negative amount. */
  overspendBefore: Minor;
  /** Income so far less what's been assigned, before any overspending comes out of it. */
  unspent: Minor;
}

const START: MonthEnd = { available: new Map(), overspend: 0, overspendBefore: 0, unspent: 0 };

function nextMonthEnd(ledger: Ledger, month: Month, previous: MonthEnd): MonthEnd {
  let assigned: Minor = 0;
  let overspend: Minor = 0;
  const available = new Map<string, Minor>();
  for (const id of ledger.categoryIds) {
    const assignedHere = ledger.assignedIn(month, id);
    const balance = Math.max(previous.available.get(id) ?? 0, 0) + assignedHere + ledger.activityIn(month, id);
    available.set(id, balance);
    assigned += assignedHere;
    overspend += Math.min(balance, 0);
  }
  return {
    available,
    overspend,
    overspendBefore: previous.overspendBefore + previous.overspend,
    unspent: previous.unspent + ledger.readyMoneyIn(month) - assigned,
  };
}

/** What a budget month shows, worked out by walking through every month before it. */
export interface MonthBalances {
  /** What each category has in the month. */
  available: ReadonlyMap<string, Minor>;
  /** What each category had going into the month today is in. */
  opening: ReadonlyMap<string, Minor>;
  readyToAssign: Minor;
  overspentLastMonth: Minor;
}

export function balancesIn(ledger: Ledger, month: Month, current: Month): MonthBalances {
  const ends = new Map<Month, MonthEnd>();
  let previous = START;
  let opening: MonthBalances['opening'] = new Map();
  let beforeMonth = START;
  for (const each of ledger.timeline()) {
    if (each === current) opening = previous.available;
    if (each === month) beforeMonth = previous;
    previous = nextMonthEnd(ledger, each, previous);
    ends.set(each, previous);
  }
  const { available, overspendBefore } = ends.get(month) as MonthEnd;
  const unspentFromHere = [...ends].filter(([each]) => each >= month).map(([, end]) => end.unspent);
  return {
    available,
    opening,
    readyToAssign: Math.min(...unspentFromHere) + overspendBefore,
    overspentLastMonth: 0 - beforeMonth.overspend,
  };
}
