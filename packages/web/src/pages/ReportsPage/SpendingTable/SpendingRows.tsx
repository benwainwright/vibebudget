import { clsx } from 'clsx';
import { ReportScroll } from '#src/components/features/reports/ReportTable/ReportScroll.tsx';
import { DrawnAfter } from '#src/components/core/FirstRows/DrawnAfter.tsx';
import { SpendingFoot } from './SpendingFoot.tsx';
import { SpendingHead } from './SpendingHead.tsx';
import { SpendingSection } from './SpendingSection.tsx';
import styles from './SpendingTable.module.css';
import type { useSpendingTable } from './useSpendingTable.ts';

type SpendingRowsProperties = Readonly<
  Pick<
    ReturnType<typeof useSpendingTable>,
    'months' | 'income' | 'sections' | 'spent' | 'left' | 'drill'
  >
>;

export function SpendingRows({
  months,
  income,
  sections,
  spent,
  left,
  drill,
}: SpendingRowsProperties) {
  return (
    <ReportScroll months={months}>
      <table
        className={clsx('app-table', styles['spendingRows'])}
        aria-label="Spending by category and month"
      >
        <SpendingHead months={months} />
        <tbody>
          {income.length > 0 && (
            <SpendingSection
              kind="income"
              section={{ name: 'Income', rows: income }}
              months={months}
              drill={drill}
            />
          )}
          {sections.map((section) => (
            <SpendingSection
              key={section.name}
              kind="spending"
              section={section}
              months={months}
              drill={drill}
            />
          ))}
        </tbody>
        <DrawnAfter>
          <SpendingFoot spent={spent} left={left} />
        </DrawnAfter>
      </table>
    </ReportScroll>
  );
}
