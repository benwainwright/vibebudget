import type { Minor } from '@budget/core';
import { Flex } from 'antd';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { ActivityHead } from './ActivityHead.tsx';

interface ActivityTableProperties {
  readonly label: string;
  readonly total: Minor;
  readonly search: string;
  readonly more?: ReactNode;
  readonly children: ReactNode;
}

export function ActivityTable({ label, total, search, more, children }: ActivityTableProperties) {
  return (
    <Flex vertical gap={12}>
      <div className="app-table-wrap">
        <table className="app-table" aria-label={label}>
          <ActivityHead />
          <tbody>{children}</tbody>
          <tfoot>
            <tr data-testid="activity-total">
              <th colSpan={2}>Total</th>
              <th className="num">
                <Amount value={total} />
              </th>
            </tr>
          </tfoot>
        </table>
        {more}
      </div>
      <Link to={search}>Open in Transactions</Link>
    </Flex>
  );
}
