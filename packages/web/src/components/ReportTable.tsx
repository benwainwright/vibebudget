import { Flex } from 'antd';
import { Fragment, type ReactNode } from 'react';
import { money, shortMonth } from '../format.ts';
import { Muted, PlainButton } from '../ui.tsx';
import { ReportRangePicker, useReportRange } from './ReportRangePicker.tsx';

/** Opens what's behind a row's amounts: those of one of its months, or of them all when that's null. */
export interface DrillDown {
  name: string;
  months: string[];
  open: (month: string | null) => void;
}

/** An amount in a report, a dash for none. */
const cell = (amount: number, strong = false, press?: { label: string; open: () => void }) => (
  <td className="num" style={{ fontWeight: strong ? 600 : undefined, color: amount === 0 ? 'rgba(0,0,0,0.45)' : undefined }}>
    {amount === 0 ? (
      '–'
    ) : press ? (
      <PlainButton className="report-amount" aria-label={`${press.label}: ${money(amount)}`} onClick={press.open}>
        {money(amount)}
      </PlainButton>
    ) : (
      money(amount)
    )}
  </td>
);

/** A row's months, then its total and its monthly average. With a drill-down, all but the average can be pressed. */
export const totals = (amounts: number[], strong = false, drill?: DrillDown) => {
  const press = (month: string | null) =>
    drill && {
      label: `${drill.name}, ${month === null ? 'total' : shortMonth(month)}`,
      open: () => {
        drill.open(month);
      },
    };
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  return (
    <>
      {amounts.map((amount, index) => (
        <Fragment key={index}>{cell(amount, strong, press(drill?.months[index] ?? null))}</Fragment>
      ))}
      {cell(total, true, press(null))}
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
