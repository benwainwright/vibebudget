import { Flex } from 'antd';
import { Fragment, type ReactNode } from 'react';
import { money, shortMonth } from '../format.ts';
import { Muted, PlainButton } from '../ui.tsx';
import { ReportRangePicker, useReportRange } from './ReportRangePicker.tsx';

export interface DrillDown {
  name: string;
  months: string[];
  open: (month: string | null) => void;
}

interface CellInput {
  amount: number;
  strong?: boolean;
  press?: { label: string; open: () => void } | undefined;
}

const cell = ({ amount, strong = false, press }: CellInput) => (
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

export const totals = ({ amounts, strong = false, drill }: { amounts: number[]; strong?: boolean; drill?: DrillDown }) => {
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
        <Fragment key={index}>{cell({ amount, strong, press: press(drill?.months.at(index) ?? null) })}</Fragment>
      ))}
      {cell({ amount: total, strong: true, press: press(null) })}
      {cell({ amount: Math.round(total / amounts.length), strong })}
    </>
  );
};

export function ReportHeading({ children }: { children: ReactNode }) {
  const { range, change } = useReportRange();
  return (
    <Flex justify="space-between" align="center" gap={12} wrap>
      <Muted>{children}</Muted>
      <ReportRangePicker range={range} onChange={change} />
    </Flex>
  );
}
