import { Flex } from 'antd';
import { Fragment, type ReactNode } from 'react';
import { money } from '../format.ts';
import { Muted } from '../ui.tsx';
import { ReportRangePicker, useReportRange } from './ReportRangePicker.tsx';

/** An amount in a report, a dash for none. */
const cell = (amount: number, strong = false) => (
  <td className="num" style={{ fontWeight: strong ? 600 : undefined, color: amount === 0 ? 'rgba(0,0,0,0.45)' : undefined }}>
    {amount === 0 ? '–' : money(amount)}
  </td>
);

/** A row's months, then its total and its monthly average. */
export const totals = (amounts: number[], strong = false) => {
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  return (
    <>
      {amounts.map((amount, index) => (
        <Fragment key={index}>{cell(amount, strong)}</Fragment>
      ))}
      {cell(total, true)}
      {cell(Math.round(total / amounts.length), strong)}
    </>
  );
};

/** What a report says about itself, and the dates it covers, above it. */
export function ReportHeading({ children }: { children: ReactNode }) {
  const { range, change } = useReportRange();
  return (
    <Flex justify="space-between" align="center" gap={12} wrap>
      <Muted>{children}</Muted>
      <ReportRangePicker range={range} onChange={change} />
    </Flex>
  );
}
