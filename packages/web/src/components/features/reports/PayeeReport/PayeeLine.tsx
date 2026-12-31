import { hasText } from '@budget/core';
import type { Line } from './by-tag.ts';
import { Link } from 'react-router';
import { TotalCells } from '#src/components/features/reports/ReportTable/TotalCells.tsx';
import type { usePayeeReport } from './usePayeeReport.ts';

interface PayeeLineProperties extends Pick<ReturnType<typeof usePayeeReport>, 'what' | 'linkTo' | 'months'> {
  readonly line: Line;
}

export function PayeeLine({ what, linkTo, months, line }: Readonly<PayeeLineProperties>) {
  return (
    <tr data-testid={`${what}-${line.name}`}>
      <th scope="row" className="sticky-left">
        {hasText(line.query) ? (
          <Link to={linkTo(line.query)} className="category-link">
            {line.name}
          </Link>
        ) : (
          line.name
        )}
      </th>
      <TotalCells amounts={line.amounts} months={months} />
      <td className="num">{line.count}</td>
    </tr>
  );
}
