import type { Section } from '../../../auto-budget/sections.ts';
import { StepRow } from '../StepRow/StepRow.tsx';

const COLUMN = { overfunded: 'Why', overspend: 'Why', payment: 'Payment', target: 'Target' } as const;

interface StepTableProperties {
  readonly section: Section;
}

export function StepTable({ section }: StepTableProperties) {
  return (
    <div className="app-table-wrap" style={{ marginTop: 8 }}>
      <table className="app-table" aria-label={section.title}>
        <thead>
          <tr>
            <th>Category</th>
            <th>{COLUMN[section.kind]}</th>
            <th className="num">{section.kind === 'overfunded' ? 'Taken back' : 'Assigned'}</th>
          </tr>
        </thead>
        <tbody>
          {section.rows.map(({ step, short, detail }, index) => (
            <StepRow key={index} step={step} detail={detail} short={short} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
