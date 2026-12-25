import { money } from '../../../lib/format.ts';
import { Tag } from 'antd';

interface HistoryRowProperties {
  readonly transfer: {
    readonly id: string;
    readonly potId: string;
    readonly amount: number;
    readonly dedupeId: string;
    readonly balanceBefore: number | null;
    readonly status: 'done' | 'failed';
    readonly error: string | null;
    readonly createdAt: string;
  };
  readonly potName: (id: string) => string;
}

export function HistoryRow({ transfer, potName }: HistoryRowProperties) {
  return (
    <tr>
      <td style={{ padding: '2px 12px 2px 0' }}>{new Date(transfer.createdAt).toLocaleString('en-GB')}</td>
      <td style={{ padding: '2px 12px' }}>
        {transfer.amount > 0 ? `${money(transfer.amount)} into ` : `${money(-transfer.amount)} out of `}
        {potName(transfer.potId)}
      </td>
      <td style={{ padding: '2px 0' }}>
        {transfer.status === 'done' ? (
          <Tag color="green">Done</Tag>
        ) : (
          <Tag color="red" title={transfer.error ?? ''}>
            Failed
          </Tag>
        )}
      </td>
    </tr>
  );
}
