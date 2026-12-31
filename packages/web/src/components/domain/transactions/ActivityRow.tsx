import { hasText, type IsoDate } from '@budget/core';
import { Tag } from 'antd';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { formatDate } from '#src/lib/format.ts';
import { getPayeeName } from '#src/lib/payee-name.ts';
import { getClause, searchLink } from '#src/lib/search-link.ts';
import { Muted } from '#src/components/core/Muted.tsx';

interface ActivityRowProperties {
  readonly date: IsoDate;
  readonly payee: string;
  readonly account: string;
  readonly memo?: string;
  readonly isSplit?: boolean;
  readonly children: ReactNode;
}

export function ActivityRow({ date, payee, account, memo, isSplit = false, children }: ActivityRowProperties) {
  return (
    <tr data-testid="activity">
      <td style={{ whiteSpace: 'nowrap' }}>{formatDate(date)}</td>
      <th scope="row" style={{ width: '100%', overflowWrap: 'anywhere' }}>
        <Link to={searchLink(`${getClause('payee', payee)} and date = ${date}`)} className="category-link">
          {getPayeeName({ payee })}
        </Link>{' '}
        {isSplit && <Tag>Part of a split</Tag>}
        <div>
          <Muted small>{hasText(memo) ? `${memo} · ${account}` : account}</Muted>
        </div>
      </th>
      <td className="num">{children}</td>
    </tr>
  );
}
