import type { Section } from '#src/auto-budget/sections.ts';
import { AmountsTable, type AmountRow } from '#src/components/features/history/AmountsTable/AmountsTable.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';

const DETAIL = { overfunded: 'Why', overspend: 'Why', payment: 'Payment', target: 'Target' } as const;

interface StepSectionProperties {
  readonly section: Section;
}

const buildAmountRow = ({ step, short, detail }: Section['rows'][number]): AmountRow => ({
  name: step.categoryName,
  detail,
  amount: Math.abs(step.amount),
  warning: step.amount < short ? `${formatMoneyAmount(short - step.amount)} still short` : undefined,
});

export function StepSection({ section }: StepSectionProperties) {
  const rows = section.rows.map((row) => buildAmountRow(row));
  return (
    <AmountsTable
      title={section.title}
      columns={['Category', DETAIL[section.kind], section.kind === 'overfunded' ? 'Taken back' : 'Assigned']}
      rows={rows}
      total={rows.reduce((total, { amount }) => total + amount, 0)}
    />
  );
}
