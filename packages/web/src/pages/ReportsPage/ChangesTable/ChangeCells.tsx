import { AmountOrDash } from '#src/components/domain/money/AmountOrDash.tsx';
import { AmountCell } from '#src/components/features/reports/ReportTable/AmountCell/AmountCell.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';
import type { Change } from './changes.ts';

interface ChangeCellsProperties {
  readonly of: Change;
  readonly strong?: boolean;
  readonly press?: { readonly name: string; readonly open: (when: 'before' | 'chosen') => void };
}

const showSigned = (amount: number) => `${amount > 0 ? '+' : ''}${formatMoneyAmount(amount)}`;

const pressFor = (press: ChangeCellsProperties['press'], when: 'before' | 'chosen') =>
  press && {
    label: `${press.name}, ${when === 'before' ? 'before' : 'these dates'}`,
    open: () => {
      press.open(when);
    },
  };

export function ChangeCells({ of, strong = false, press }: ChangeCellsProperties) {
  return (
    <>
      <AmountCell amount={of.before} strong={strong} press={pressFor(press, 'before')} />
      <AmountCell amount={of.chosen} strong={strong} press={pressFor(press, 'chosen')} />
      <td className="num" style={{ fontWeight: 600 }}>
        <AmountOrDash amount={of.change} show={showSigned} />
      </td>
    </>
  );
}
