import type { Line } from '../by-tag.ts';
import { Link } from 'react-router';
import { TotalCells } from '../../ReportTable/TotalCells/TotalCells.tsx';
import type { usePayeeReport } from '../usePayeeReport.ts';

interface PayeeLineProperties extends Pick<ReturnType<typeof usePayeeReport>, 'what' | 'transactionsOf'> {
  readonly line: Line;
}

export function PayeeLine({ what, transactionsOf, line }: Readonly<PayeeLineProperties>) {
  return (
    <tr data-testid={`${what}-${line.name}`}>
      <td className="sticky-left">
        {line.query ? (
          <Link to={transactionsOf(line.query)} className="category-link">
            {line.name}
          </Link>
        ) : (
          line.name
        )}
      </td>
      <TotalCells amounts={line.amounts} />
      <td className="num">{line.count}</td>
    </tr>
  );
}
