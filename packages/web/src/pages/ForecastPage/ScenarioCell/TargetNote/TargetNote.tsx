import type { ScenarioCell as Cell } from '@budget/core';
import { Muted } from '../../../../components/Muted/Muted.tsx';
import { formatMonth, isShortTarget } from '@budget/core';
import { money } from '../../../../lib/format.ts';
import type { useScenarioCell } from '../useScenarioCell.ts';

interface TargetNoteProperties extends Pick<ReturnType<typeof useScenarioCell>, 'own' | 'rule'> {
  readonly cell: Cell;
}

export function TargetNote({ own, rule, cell }: Readonly<TargetNoteProperties>) {
  return (
    <Muted small>
      {own ? `Changed in this scenario from ${formatMonth(own.month)}` : rule ? 'As in your budget' : ''}
      {own?.until && ` to ${formatMonth(own.until)}`}
      {cell.line.targetSnoozed && ' · snoozed this month'}
      {rule && !isShortTarget(rule) && !cell.line.targetSnoozed && ` · ${money(cell.target as number)} this month`}
    </Muted>
  );
}
