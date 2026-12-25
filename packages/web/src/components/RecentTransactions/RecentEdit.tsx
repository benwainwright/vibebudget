import styles from './RecentTransactions.module.css';
import { isPending, SPLIT_CATEGORY_ID } from '@budget/core';
import { Button } from 'antd';
import { EditOutlined } from '@ant-design/icons';
import { formatDate } from '../../lib/format.ts';
import type { useRecentTransactions } from './useRecentTransactions.ts';

interface RecentEditProperties extends Pick<ReturnType<typeof useRecentTransactions>, 'setPending' | 'setDialog'> {
  readonly item:
    | {
        id: string;
        accountId: string;
        date: string;
        amount: number;
        payee: string;
        originalPayee?: string;
        memo: string;
        memoByHand: boolean;
        note: string;
        tags: string[];
        categoryId: string | null;
        categoryByHand: boolean;
        source: 'bank' | 'manual';
        recurringId: string | null;
        splits: { categoryId: string; amount: number; payee: string; transferAccountId: string | null }[];
        transferAccountId: string | null;
        balance?: number;
        awaitingBank?: boolean;
        pendingImportId?: string;
      }
    | {
        accountId: string;
        importId: string;
        date: string;
        amount: number;
        payee: string;
        originalPayee?: string;
        memo: string;
        categoryId: string | null;
        transferAccountId: string | null;
        chosen: boolean;
        recurringId: string | null;
        typedId?: string;
      };
}

export function RecentEdit({ setPending, setDialog, item }: Readonly<RecentEditProperties>) {
  return (
    <span className={styles['recentEdit']}>
      {!(isPending(item) && item.categoryId === SPLIT_CATEGORY_ID) && (
        <Button
          type="text"
          className="row-action"
          icon={<EditOutlined aria-hidden />}
          title="Edit"
          aria-label={`Edit ${item.payee}, ${formatDate(item.date)}`}
          onClick={() => {
            if (isPending(item)) {
              setPending(item);
            } else {
              setDialog({ kind: 'edit', transaction: item });
            }
          }}
        />
      )}
    </span>
  );
}
