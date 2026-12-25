import { SpendingFoot } from './SpendingFoot.tsx';
import { SpendingHead } from './SpendingHead.tsx';
import { SpendingSection } from './SpendingSection.tsx';
import type { useSpendingTable } from './useSpendingTable.ts';

type SpendingRowsProperties = Readonly<
  Pick<ReturnType<typeof useSpendingTable>, 'months' | 'income' | 'sections' | 'spent' | 'left' | 'drill'>
>;

export function SpendingRows({ months, income, sections, spent, left, drill }: SpendingRowsProperties) {
  return (
    <div className="app-table-wrap">
      <table className="app-table" style={{ minWidth: 600 }} aria-label="Spending by category and month">
        <SpendingHead months={months} />
        <tbody>
          {income.length > 0 && <SpendingSection kind="income" section={{ name: 'Income', rows: income }} months={months} drill={drill} />}
          {sections.map((section) => (
            <SpendingSection key={section.name} kind="spending" section={section} months={months} drill={drill} />
          ))}
        </tbody>
        <SpendingFoot spent={spent} left={left} />
      </table>
    </div>
  );
}
