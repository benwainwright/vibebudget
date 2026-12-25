import {
  isPending,
  recentKey,
  SPLIT_CATEGORY_ID,
  type Account,
  type Category,
  type CategoryGroup,
  type PendingTransaction,
  type RecentTransaction,
} from '@budget/core';
import { ClockCircleOutlined, EditOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Skeleton, Tag, Typography } from 'antd';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { formatDate } from '../format.ts';
import { categoryName, splitNames } from '../labels.ts';
import { TransactionDialog, type DialogChoice } from '../pages/transactions/TransactionDialog.tsx';
import { transferTargets } from '../pages/transactions/rows.tsx';
import { useTransactionActions, type TransactionActions } from '../pages/transactions/useTransactionActions.ts';
import { useAccounts, useCategories, useDashboard } from '../queries.ts';
import { clause, searchLink } from '../searchLink.ts';
import { Amount, Muted } from '../ui.tsx';
import { CategorySelect, fromChoice, toChoice } from './CategorySelect.tsx';
import { PanelLink, SlideIn } from './SlideIn.tsx';

/** The category a transaction has. One with none opens the panel for choosing it. */
function CategoryPill({
  item,
  categories,
  accounts,
}: {
  item: RecentTransaction;
  categories: Category[];
  accounts: Account[] | undefined;
}) {
  if (item.categoryId === null) {
    return (
      <PanelLink to={`/categorise/${encodeURIComponent(recentKey(item))}`} aria-label={`Categorise ${item.payee}`}>
        <Tag color="orange" className="recent-pill">
          Uncategorised
        </Tag>
      </PanelLink>
    );
  }
  if (item.categoryId === SPLIT_CATEGORY_ID) {
    return (
      <Tag className="recent-pill" title={isPending(item) ? undefined : splitNames(item.splits, categories, accounts)}>
        Split
      </Tag>
    );
  }
  const name = categoryName(item.categoryId, categories);
  return (
    <Tag color="blue" className="recent-pill" title={name}>
      {name}
    </Tag>
  );
}

/** The date. A narrow card leaves out its year, and a phone's the whole of it. */
function RecentDate({ date }: { date: string }) {
  const full = formatDate(date);
  const year = full.lastIndexOf(' ');
  return (
    <span className="recent-date" title={full}>
      {full.slice(0, year)}
      <span className="recent-year">{full.slice(year)}</span>
    </span>
  );
}

/** What can be changed about a payment the bank hasn't settled: its category. The bank still replaces the rest. */
function PendingForm({
  payment,
  groups,
  categories,
  accounts,
  actions,
  onDone,
}: {
  payment: PendingTransaction;
  groups: CategoryGroup[];
  categories: Category[];
  accounts: Account[] | undefined;
  actions: TransactionActions;
  onDone: () => void;
}) {
  const before = toChoice(payment.categoryId, payment.transferAccountId);
  const [choice, setChoice] = useState(before);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (choice !== before) actions.categorisePending(payment, fromChoice(choice));
    onDone();
  };
  return (
    <form onSubmit={submit} aria-label="Edit pending payment">
      <Flex vertical gap={16}>
        <Flex justify="space-between" gap={8}>
          <Typography.Text>{formatDate(payment.date)}</Typography.Text>
          <Amount value={payment.amount} strong />
        </Flex>
        <CategorySelect
          label="Category"
          hideLabel={false}
          value={choice}
          groups={groups}
          categories={categories}
          transferAccounts={transferTargets(accounts, payment.accountId)}
          onChange={setChoice}
          offerNone
        />
        <Muted small>The bank hasn’t settled this yet. Once it has, you can change everything else about it here too.</Muted>
        <Flex justify="end">
          <Button type="primary" htmlType="submit">
            Save
          </Button>
        </Flex>
      </Flex>
    </form>
  );
}

/** The latest transactions in every account, each with its category and a way to edit it. */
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
              {/* A pending payment typed in as a split can't be changed until it settles. */}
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
