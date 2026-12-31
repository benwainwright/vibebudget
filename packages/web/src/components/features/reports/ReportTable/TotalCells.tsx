import { formatShortMonth } from '#src/lib/format.ts';
import { computeMonthlyAverage } from '#src/lib/monthly-average.ts';
import { AmountCell } from './AmountCell/AmountCell.tsx';

export interface DrillDown {
  readonly name: string;
  readonly months: readonly string[];
  readonly open: (month: string | null) => void;
}

interface TotalCellsProperties {
  readonly amounts: readonly number[];
  readonly months: readonly string[];
  readonly strong?: boolean;
  readonly drill?: DrillDown;
}

const pressFor = (drill: DrillDown | undefined, month: string | null) =>
  drill && {
    label: `${drill.name}, ${month === null ? 'total' : formatShortMonth(month)}`,
    open: () => {
      drill.open(month);
    },
  };

export function TotalCells({ amounts, months, strong = false, drill }: TotalCellsProperties) {
  let total = 0;
  for (const amount of amounts) {
    total += amount;
  }
  return (
    <>
      {amounts.map((amount, index) => (
        <AmountCell key={index} amount={amount} strong={strong} press={pressFor(drill, drill?.months.at(index) ?? null)} />
      ))}
      <AmountCell amount={total} strong press={pressFor(drill, null)} />
      <AmountCell amount={computeMonthlyAverage({ amounts, months })} strong={strong} />
    </>
  );
}
