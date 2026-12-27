import { hasText, type IsoDate } from '@budget/core';
import { Tag } from 'antd';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { formatDate } from '#src/lib/format.ts';
import { clause, searchLink } from '#src/lib/search-link.ts';
import { Muted } from './Muted.tsx';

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
      <td style={{ width: '100%', overflowWrap: 'anywhere' }}>
        <Link to={searchLink(`${clause('payee', payee)} and date = ${date}`)} className="category-link">
          {payee || 'No payee'}
        </Link>{' '}
        {isSplit && <Tag title="Part of a split transaction">Split</Tag>}
        <div>
          <Muted small>{hasText(memo) ? `${memo} · ${account}` : account}</Muted>
        </div>
      </td>
      <td className="num">{children}</td>
    </tr>
  );
}
