import type { ScenarioCell as Cell } from '@budget/core';
import { Muted } from '#src/components/core/Muted.tsx';
import { required, formatMonth, isShortTarget, hasText } from '@budget/core';
import { money } from '#src/lib/format.ts';
import type { useScenarioCell } from './useScenarioCell.ts';

interface TargetNoteProperties extends Pick<ReturnType<typeof useScenarioCell>, 'own' | 'rule'> {
  readonly cell: Cell;
}

const sourceOf = ({ own, rule }: Pick<TargetNoteProperties, 'own' | 'rule'>) => {
  if (own) {
    const start = `Changed in this scenario from ${formatMonth(own.month)}`;
    return hasText(own.until) ? `${start} to ${formatMonth(own.until)}` : start;
  }
  return rule ? 'As in your budget' : '';
};

const stateOf = ({ rule, cell }: Pick<TargetNoteProperties, 'rule' | 'cell'>) => {
  if (cell.line.targetSnoozed) {
    return ' · snoozed this month';
  }
  return rule && !isShortTarget(rule) ? ` · ${money(required(cell.target))} this month` : '';
};

export function TargetNote({ own, rule, cell }: Readonly<TargetNoteProperties>) {
  return (
    <Muted small>
      {sourceOf({ own, rule })}
      {stateOf({ rule, cell })}
    </Muted>
  );
}
