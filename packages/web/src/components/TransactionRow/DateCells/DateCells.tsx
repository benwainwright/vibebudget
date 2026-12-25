import type { RowContext } from '../row-context.ts';
import { formatDate } from '../../../lib/format.ts';

export function DateCells({ date, accountId, context }: { date: string; accountId: string; context: RowContext }) {
  return (
    <>
      <td className="c-date" style={{ whiteSpace: 'nowrap' }}>
        {formatDate(date)}
      </td>
      {context.showAccount && <td className="hide-narrow">{context.accountName.get(accountId)}</td>}
    </>
  );
}
