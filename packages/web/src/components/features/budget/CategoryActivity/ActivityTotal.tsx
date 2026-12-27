import { Amount } from '#src/components/domain/money/Amount.tsx';

interface ActivityTotalProperties {
  readonly total: number;
}

export function ActivityTotal({ total }: ActivityTotalProperties) {
  return (
    <tfoot>
      <tr data-testid="activity-total">
        <th colSpan={2}>Total</th>
        <th className="num">
          <Amount value={total} />
        </th>
      </tr>
    </tfoot>
  );
}
