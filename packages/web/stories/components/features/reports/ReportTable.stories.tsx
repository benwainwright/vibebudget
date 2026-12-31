import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { MonthHeads } from '#src/components/features/reports/ReportTable/MonthHeads.tsx';
import { TotalCells } from '#src/components/features/reports/ReportTable/TotalCells.tsx';
import { ReportScroll } from '#src/components/features/reports/ReportTable/ReportScroll.tsx';
import { PAYEE_AMOUNTS } from '#stories/support/sample-reports.ts';

const MONTHS = ['2026-10', '2026-11', '2026-12'];

const meta = {
  component: ReportScroll,
  args: { months: MONTHS, children: null },
  render: ({ months }) => (
    <ReportScroll months={months}>
      <table className="app-table">
        <thead>
          <tr>
            <th className="sticky-left report-names">Category</th>
            <MonthHeads months={months} />
            <th className="num">Total</th>
            <th className="num">Average</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="sticky-left">Food</td>
            <TotalCells amounts={PAYEE_AMOUNTS} months={months} drill={{ name: 'Food', months, open: fn() }} />
          </tr>
        </tbody>
      </table>
    </ReportScroll>
  ),
} satisfies Meta<typeof ReportScroll>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
