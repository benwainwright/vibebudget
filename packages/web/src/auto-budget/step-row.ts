import type { Step } from './types.ts';
import type { Section } from './sections.ts';
import { money } from '../lib/format.ts';
import { describeTarget } from '../lib/describe-target.ts';
import { formatMonth } from '@budget/core';
import { day } from './run-text.ts';
import { isDueAgainInMonth, describeMonth } from './target-dates.ts';

export function row(step: Step): Section['rows'][number] {
  const { reason } = step;
  switch (reason.kind) {
    case 'overfunded': {
      return {
        step,
        short: step.amount,
        detail: reason.rule
          ? `Had ${money(reason.had)} towards ${describeTarget(reason.rule)}`
          : reason.goal > 0
            ? `Had ${money(reason.had)}, and its scheduled payments need ${money(reason.goal)}`
            : `Had ${money(reason.had)}, with no target or scheduled payments that need it`,
      };
    }
    case 'overspend': {
      return {
        step,
        short: reason.overspent,
        detail: reason.ahead
          ? `Had ${money(reason.overspent)} less than nothing in ${formatMonth(step.month)}`
          : `Overspent by ${money(reason.overspent)}`,
      };
    }
    case 'payment': {
      return { step, short: reason.cost - reason.had, detail: `${reason.name}, ${money(reason.cost)} due ${day(reason.date)}` };
    }
    case 'target': {
      if (reason.snoozed)
        return { step, short: reason.goal - reason.had, detail: `${describeTarget(reason.rule)}, snoozed. Got back what it already had.` };
      if (reason.goal === 0)
        return { step, short: -reason.had, detail: `${describeTarget(reason.rule)}. Got back what had been taken out of it.` };
      return {
        step,
        short: reason.goal - reason.had,
        detail: isDueAgainInMonth(reason.rule)
          ? describeMonth(reason.rule, step.month)
          : `${describeTarget(reason.rule)}${reason.date ? `, due ${day(reason.date)}` : ''}`,
      };
    }
  }
}
