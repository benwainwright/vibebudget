import type { CategoryActivityItem } from '@budget/core';
import { dayOf } from '../../lib/format.ts';
import { Tag } from 'antd';
import { Muted } from '../Muted/Muted.tsx';
import { Amount } from '../Amount/Amount.tsx';

interface ActivityTableProperties {
  readonly items: CategoryActivityItem[];
}

export function ActivityTable({ items }: ActivityTableProperties) {
  return (
    <div style={{ maxHeight: 'min(400px, 50vh)', overflowY: 'auto' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <tbody>
          {items.map((item) => (
            <tr key={item.id} data-testid="activity-item">
              <td style={{ whiteSpace: 'nowrap', padding: '2px 8px 2px 0' }}>{dayOf(item.date)}</td>
              <td style={{ padding: '2px 8px' }}>
                {item.payee} {item.split && <Tag title="Part of a split transaction">Split</Tag>}
              </td>
              <td style={{ padding: '2px 8px' }}>
                <Muted small>{item.account}</Muted>
              </td>
              <td style={{ whiteSpace: 'nowrap', textAlign: 'right', padding: '2px 8px' }}>
                <Amount value={item.amount} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
