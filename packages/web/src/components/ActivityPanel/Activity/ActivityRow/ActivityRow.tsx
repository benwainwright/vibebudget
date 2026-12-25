import type { ReportActivity } from '@budget/core';
import { formatDate, money } from '../../../../lib/format.ts';
import { Link } from 'react-router';
import { searchLink, clause } from '../../../../lib/search-link.ts';
import { Muted } from '../../../Muted/Muted.tsx';

interface ActivityRowProperties {
  readonly item: ReportActivity;
}

export function ActivityRow({ item }: ActivityRowProperties) {
  return (
    <tr data-testid="activity">
      <td style={{ whiteSpace: 'nowrap' }}>{formatDate(item.date)}</td>
      <td style={{ width: '100%', overflowWrap: 'anywhere' }}>
        <Link to={searchLink(`${clause('payee', item.payee)} and date = ${item.date}`)} className="category-link">
          {item.payee || 'No payee'}
        </Link>
        {item.memo && (
          <div>
            <Muted small>{item.memo}</Muted>
          </div>
        )}
      </td>
      <td className="num">{money(item.amount)}</td>
    </tr>
  );
}
