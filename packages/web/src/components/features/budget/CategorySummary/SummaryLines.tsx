import type { Minor } from '@budget/core';
import type { summarise } from './summarise.ts';
import { formatCell } from '#src/lib/format.ts';
import { SummaryLine } from './SummaryLine.tsx';

interface SummaryLinesProperties {
  readonly totals: ReturnType<typeof summarise>;
  readonly income?: Minor;
}

export function SummaryLines({ totals, income }: SummaryLinesProperties) {
  return (
    <dl>
      {income !== undefined && <SummaryLine label="Income" amount={income} />}
      <SummaryLine label="Left over from last month" amount={totals.leftover} />
      <SummaryLine label="Assigned" amount={totals.assigned} />
      <SummaryLine label="Activity" amount={totals.activity} show={formatCell} />
      {totals.fromCash !== 0 && <SummaryLine label="From cash set aside" amount={totals.fromCash} />}
      <SummaryLine label="Available" amount={totals.available} strong />
      <SummaryLine label="To add" amount={totals.toAdd} />
      <SummaryLine label="Overfunded" amount={totals.overfunded} />
    </dl>
  );
}
