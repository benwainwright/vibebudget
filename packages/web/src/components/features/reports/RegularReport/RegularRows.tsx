import { Muted } from '#src/components/core/Muted.tsx';
import { AmountCell } from '#src/components/features/reports/ReportTable/AmountCell/AmountCell.tsx';
import { describeFrequencyLabel } from '#src/lib/labels.ts';
import type { RegularGroup, RegularPayment } from './regular-costs.ts';

interface RegularRowsProperties {
  readonly name: string;
  readonly group: RegularGroup;
}

const describeRepeat = ({ frequency, isLastAmount }: RegularPayment) =>
  `${describeFrequencyLabel(frequency)}${isLastAmount ? ', at the last amount' : ''}`;

export function RegularRows({ name, group }: RegularRowsProperties) {
  return (
    group.payments.length > 0 && (
      <tbody>
        <tr className="app-table-group" data-testid={`regular-group-${name}`}>
          <th scope="row">{name}</th>
          <td />
          <AmountCell amount={group.monthly} strong />
          <AmountCell amount={group.yearly} strong />
        </tr>
        {group.payments.map((payment) => (
          <tr key={payment.id} data-testid={`regular-${payment.name}`}>
            <th scope="row" style={{ overflowWrap: 'anywhere' }}>
              {payment.name}
              <div>
                <Muted small>{describeRepeat(payment)}</Muted>
              </div>
            </th>
            <AmountCell amount={payment.each} strong={false} />
            <AmountCell amount={payment.monthly} strong={false} />
            <AmountCell amount={payment.yearly} strong={false} />
          </tr>
        ))}
      </tbody>
    )
  );
}
