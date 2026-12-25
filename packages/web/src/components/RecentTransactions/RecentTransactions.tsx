import { useDashboard, useCategories, useAccounts } from '../../queries/use-queries.ts';
import { useTransactionActions } from '../TransactionRow/useTransactionActions.ts';
import { useState } from 'react';
import { type DialogChoice, TransactionDialog } from '../TransactionDialog/TransactionDialog.tsx';
import { type PendingTransaction, recentKey, isPending, SPLIT_CATEGORY_ID } from '@budget/core';
import { Alert, Skeleton, Button } from 'antd';
import { Muted } from '../Muted/Muted.tsx';
import { RecentDate } from './RecentDate/RecentDate.tsx';
import { Link } from 'react-router';
import { searchLink, clause } from '../../lib/search-link.ts';
import { CategoryPill } from './CategoryPill/CategoryPill.tsx';
import { ClockCircleOutlined, EditOutlined } from '@ant-design/icons';
import { formatDate } from '../../lib/format.ts';
import { Amount } from '../Amount/Amount.tsx';
import { SlideIn } from '../SlideIn/SlideIn.tsx';
import { PendingForm } from './PendingForm/PendingForm.tsx';

export function RecentTransactions() {
  const { data } = useDashboard();
  const categories = useCategories();
  const accounts = useAccounts().data;
  const actions = useTransactionActions();
  const [dialog, setDialog] = useState<DialogChoice>(null);
  const [pending, setPending] = useState<PendingTransaction | null>(null);
  if (categories.error) return <Alert type="error" title={categories.error.message} />;
  if (!data || !categories.data) return <Skeleton active paragraph={{ rows: 3 }} />;
  if (data.recent.length === 0) return <Muted>No transactions yet.</Muted>;
  const lists = { groups: categories.data.groups, categories: categories.data.categories, accounts };
  return (
    <>
      <div className="recent-list" data-testid="recent">
        {data.recent.map((item) => (
          <div key={recentKey(item)} className="recent-row" data-testid={`recent-${item.payee}`}>
            <RecentDate date={item.date} />
            <Link className="recent-payee" to={searchLink(clause('payee', item.payee))} title={item.payee}>
              {item.payee}
            </Link>
            <span className="recent-category">
              <CategoryPill item={item} categories={lists.categories} accounts={accounts} />
              {isPending(item) && (
                <Muted small>
                  <span className="recent-pending-word">Pending</span>
                  <ClockCircleOutlined className="recent-pending-icon" title="Pending" aria-label="Pending" />
                </Muted>
              )}
            </span>
            <span className="recent-edit">
              {!(isPending(item) && item.categoryId === SPLIT_CATEGORY_ID) && (
                <Button
                  type="text"
                  className="row-action"
                  icon={<EditOutlined aria-hidden />}
                  title="Edit"
                  aria-label={`Edit ${item.payee}, ${formatDate(item.date)}`}
                  onClick={() => {
                    isPending(item) ? setPending(item) : setDialog({ kind: 'edit', transaction: item });
                  }}
                />
              )}
            </span>
            <span className="recent-amount">
              <Amount value={item.amount} />
            </span>
          </div>
        ))}
      </div>
      <TransactionDialog
        dialog={dialog}
        {...lists}
        onSplit={actions.split}
        onDialog={setDialog}
        onClose={() => {
          setDialog(null);
        }}
      />
      <SlideIn
        open={pending !== null}
        onClose={() => {
          setPending(null);
        }}
        title={`Edit ${String(pending?.payee)}`}
      >
        {pending && (
          <PendingForm
            payment={pending}
            {...lists}
            actions={actions}
            onDone={() => {
              setPending(null);
            }}
          />
        )}
      </SlideIn>
    </>
  );
}
