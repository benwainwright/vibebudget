import {
  SPLIT_CATEGORY_ID,
  type Account,
  type Category,
  type CategoryGroup,
  type PendingTransaction,
  type Transaction,
} from '@budget/core';
import {
  CheckOutlined,
  DownOutlined,
  EditOutlined,
  FilterOutlined,
  MoreOutlined,
  QuestionCircleOutlined,
  RetweetOutlined,
  RightOutlined,
  ScheduleOutlined,
  SplitCellsOutlined,
  TagOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { Button, Checkbox, Dropdown, Flex, Input, Tag, Typography, type MenuProps } from 'antd';
import { cloneElement, useState } from 'react';
import { Link } from 'react-router';
import { fromChoice, LazyCategorySelect, toChoice } from '../../components/CategorySelect.tsx';
import { DeleteButton } from '../../components/DeleteButton.tsx';
import { splitNames } from '../../labels.ts';
import { formatDate } from '../../format.ts';
import { payeeLink } from '../../searchLink.ts';
import { Amount, Muted, PlainButton, pressableRow } from '../../ui.tsx';
import type { DialogChoice } from './TransactionDialog.tsx';
import type { TransactionActions } from './useTransactionActions.ts';

/** Accounts a transaction in one account can be a transfer to or from. */
export const transferTargets = (accounts: Account[] | undefined, accountId: string | null) =>
  (accounts ?? []).filter((account) => account.id !== accountId && !account.closed);

/** What deleting a transaction also does, so you know before you confirm. */
export function deleteWarning(transaction: Transaction, accounts: Account[] | undefined): string {
  const name = transaction.payee || 'this transaction';
  const other = accounts?.find((account) => account.id === transaction.transferAccountId)?.name;
  const parts = [`Delete ${name}?`];
  if (other) parts.push(`Its other side in ${other} goes too, or needs a category if it came from the bank.`);
  if (transaction.source === 'bank') parts.push('It won’t be imported again, so this account’s balance will no longer match the bank’s.');
  return parts.join(' ');
}

/** What every row needs to show itself, and to act on what it shows. */
export interface RowContext {
  /** Whether the list is of every account, so each row names its own. */
  showAccount: boolean;
  showBalance: boolean;
  accounts: Account[] | undefined;
  accountName: ReadonlyMap<string, string>;
  scheduleName: ReadonlyMap<string, string>;
  groups: CategoryGroup[];
  categories: Category[];
  actions: TransactionActions;
  onTag: (tag: string) => void;
  /** The payees the Payees page has, by name. */
  payees: ReadonlyMap<string, unknown>;
  /** Shows only one payee's transactions. */
  onPayee: (payee: string) => void;
  onDialog: (dialog: DialogChoice) => void;
  /** The transactions ticked to change together. */
  picked: ReadonlySet<string>;
  onPick: (id: string, on: boolean) => void;
}

/** The schedule a transaction was matched to, opening it for editing. */
function ScheduleTag({ id, name }: { id: string; name: string | undefined }) {
  return (
    <Link to={`/settings/scheduled?edit=${id}`} title="Edit this schedule">
      <Tag color="purple" icon={<RetweetOutlined aria-hidden />} style={{ cursor: 'pointer' }}>
        {name ?? 'Recurring'}
      </Tag>
    </Link>
  );
}

/**
 * A row's "more" menu. Lists have one per row, so the menu itself is only
 * made once you press the button.
 */
function RowMenu({ label, items }: { label: string; items: MenuProps['items'] }) {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  const button = <Button type="text" icon={<MoreOutlined aria-hidden />} aria-label={label} />;
  if (!used) {
    return cloneElement(button, {
      onClick: () => {
        setUsed(true);
        setOpen(true);
      },
    });
  }
  return (
    <Dropdown
      trigger={['click']}
      placement="bottomRight"
      open={open}
      onOpenChange={setOpen}
      menu={{
        items,
        onClick: () => {
          setOpen(false);
        },
      }}
    >
      {button}
    </Dropdown>
  );
}

/** The cells every row starts and ends with: date, account, amount and running balance. */
function DateCells({ date, accountId, context }: { date: string; accountId: string; context: RowContext }) {
  return (
    <>
      <td className="c-date" style={{ whiteSpace: 'nowrap' }}>
        {formatDate(date)}
      </td>
      {context.showAccount && <td className="hide-narrow">{context.accountName.get(accountId)}</td>}
    </>
  );
}

function AmountCells({ amount, balance, context }: { amount: number; balance: number | undefined; context: RowContext }) {
  return (
    <>
      <td className="num c-amt">
        <Amount value={amount} strong />
      </td>
      {context.showBalance && (
        <td className="num c-bal" data-testid="balance">
          {balance !== undefined && <Amount value={balance} />}
        </td>
      )}
    </>
  );
}

/** Choosing a category swaps the field for another as it's pressed, so the press counts as on its cell. */
const CATEGORY_CELL = '.c-cat';

/** The payee's name, which shows only its transactions, and a way to it on the Payees page if it's listed there. */
function PayeeName({ payee, listed, context }: { payee: string; listed: boolean; context: RowContext }) {
  if (payee === '') return null;
  return (
    <span>
      <PlainButton
        aria-label={`Show only ${payee}`}
        title={`Show only ${payee}`}
        onClick={() => {
          context.onPayee(payee);
        }}
      >
        {payee}
      </PlainButton>
      {listed && (
        <Link className="payee-link" to={payeeLink(payee)} aria-label={`Open ${payee} in Payees`} title="Open in Payees, to tag it">
          <TeamOutlined aria-hidden />
        </Link>
      )}
    </span>
  );
}

/** A card payment the bank hasn't settled yet, which can already have a category chosen. */
export function PendingRow({ payment, balance, context }: { payment: PendingTransaction; balance?: number; context: RowContext }) {
  return (
    <tr
      data-testid={`pending-${payment.payee}`}
      className="app-table-muted"
      // It can't be ticked, so pressing it shows only its payee's transactions.
      {...(payment.payee &&
        pressableRow(() => {
          context.onPayee(payment.payee);
        }, `${CATEGORY_CELL}, .c-act`))}
    >
      <td className="c-pick" />
      <DateCells date={payment.date} accountId={payment.accountId} context={context} />
      <td className="c-payee">
        {/* A payee only on pending payments isn't on the Payees page yet. */}
        <PayeeName payee={payment.payee} listed={context.payees.has(payment.payee)} context={context} />
        <CameAs item={payment} context={context} />
        <Flex gap={4} wrap>
          <Tag>Pending</Tag>
          {payment.typedId && (
            <Tag color="green" title="Paired with what you typed in, which it becomes when it settles">
              Typed in
            </Tag>
          )}
          {payment.recurringId && <ScheduleTag id={payment.recurringId} name={context.scheduleName.get(payment.recurringId)} />}
        </Flex>
      </td>
      <td className="c-cat">
        {payment.categoryId === SPLIT_CATEGORY_ID ? (
          <Muted small>Split</Muted>
        ) : (
          <LazyCategorySelect
            label={`Category for pending ${payment.payee}`}
            value={toChoice(payment.categoryId, payment.transferAccountId)}
            groups={context.groups}
            categories={context.categories}
            accounts={context.accounts}
            transferAccounts={transferTargets(context.accounts, payment.accountId)}
            onChange={(choice) => {
              context.actions.categorisePending(payment, fromChoice(choice));
            }}
          />
        )}
      </td>
      <AmountCells amount={payment.amount} balance={balance} context={context} />
      <td className="c-act">
        <Button
          type="text"
          icon={<CheckOutlined aria-hidden />}
          aria-label={`Settle ${payment.payee} now`}
          title="Settle it now, rather than waiting for the bank. If the bank settles it for a different amount or date, those replace these."
          onClick={() => {
            context.actions.settle(payment);
          }}
        />
      </td>
    </tr>
  );
}

/**
 * What a transfer came as, such as the cash machine's name. Not shown when it's
 * only the name of one of its accounts, as moves to and from pots have.
 */
function CameAs({ item, context }: { item: Transaction | PendingTransaction; context: RowContext }) {
  const name = item.originalPayee;
  const accounts = [item.accountId, item.transferAccountId].map((id) => id && context.accountName.get(id));
  if (!name || name === item.payee || accounts.includes(name)) return null;
  return (
    <div>
      <Muted small>{name}</Muted>
    </div>
  );
}

/** The payee, with the schedule, memo, note and tags under it. */
function PayeeCell({ transaction, context }: { transaction: Transaction; context: RowContext }) {
  return (
    <td className="c-payee">
      <PayeeName payee={transaction.payee} listed context={context} />
      <CameAs item={transaction} context={context} />
      {transaction.recurringId && (
        <div>
          <ScheduleTag id={transaction.recurringId} name={context.scheduleName.get(transaction.recurringId)} />
        </div>
      )}
      {transaction.memo && (
        <div>
          <Muted small>{transaction.memo}</Muted>
        </div>
      )}
      {transaction.note && (
        <Typography.Text italic style={{ display: 'block', fontSize: 12, whiteSpace: 'pre-line' }} data-testid="note">
          {transaction.note}
        </Typography.Text>
      )}
      {transaction.tags.length > 0 && (
        <Flex gap={4} wrap style={{ marginTop: 2 }}>
          {transaction.tags.map((name) => (
            <PlainButton
              key={name}
              aria-label={`Show transactions tagged ${name}`}
              onClick={() => {
                context.onTag(name);
              }}
            >
              <Tag color="blue" icon={<TagOutlined aria-hidden />} style={{ cursor: 'pointer' }}>
                {name}
              </Tag>
            </PlainButton>
          ))}
        </Flex>
      )}
    </td>
  );
}

/** The category, chosen in place; a split one opens the split instead. */
function CategoryCell({ transaction, context }: { transaction: Transaction; context: RowContext }) {
  const openSplit = () => {
    context.onDialog({ kind: 'split', transaction });
  };
  return (
    <td className="c-cat">
      {transaction.categoryId === SPLIT_CATEGORY_ID ? (
        <Input
          aria-label={`Category for ${transaction.payee}`}
          value={`Split: ${splitNames(transaction.splits, context.categories, context.accounts)}`}
          readOnly
          size="small"
          style={{ cursor: 'pointer' }}
          onFocus={openSplit}
        />
      ) : (
        <LazyCategorySelect
          label={`Category for ${transaction.payee}`}
          value={toChoice(transaction.categoryId, transaction.transferAccountId)}
          groups={context.groups}
          categories={context.categories}
          accounts={context.accounts}
          transferAccounts={transferTargets(context.accounts, transaction.accountId)}
          onChange={(choice) => {
            context.actions.categorise(transaction.id, fromChoice(choice));
          }}
          onSplit={openSplit}
        />
      )}
    </td>
  );
}

/** A transaction, with its category chosen in place and the rest in its menu. */
export function TransactionRow({
  transaction,
  context,
  inGroup = false,
}: {
  transaction: Transaction;
  context: RowContext;
  /** Whether it's one of the day's transfers, listed under their entry. */
  inGroup?: boolean;
}) {
  const open = (kind: NonNullable<DialogChoice>['kind']) => () => {
    context.onDialog({ kind, transaction });
  };
  const picked = context.picked.has(transaction.id);
  return (
    <tr
      data-testid={`transaction-${transaction.payee}`}
      className={inGroup ? 'tx-in-group' : undefined}
      {...pressableRow(() => {
        context.onPick(transaction.id, !picked);
      }, CATEGORY_CELL)}
    >
      <td className="c-pick">
        <Checkbox
          aria-label={`Choose ${transaction.payee}`}
          checked={picked}
          onChange={(event) => {
            context.onPick(transaction.id, event.target.checked);
          }}
        />
      </td>
      <DateCells date={transaction.date} accountId={transaction.accountId} context={context} />
      <PayeeCell transaction={transaction} context={context} />
      <CategoryCell transaction={transaction} context={context} />
      <AmountCells amount={transaction.amount} balance={transaction.balance} context={context} />
      <td className="c-act">
        <Flex gap={2}>
          <RowMenu
            label={`More for ${transaction.payee}`}
            items={[
              { key: 'edit', icon: <EditOutlined aria-hidden />, label: 'Edit', onClick: open('edit') },
              { key: 'rule', icon: <FilterOutlined aria-hidden />, label: 'Create a rule from this', onClick: open('rule') },
              { key: 'schedule', icon: <ScheduleOutlined aria-hidden />, label: 'Schedule this', onClick: open('schedule') },
              { key: 'split', icon: <SplitCellsOutlined aria-hidden />, label: 'Split across categories', onClick: open('split') },
              { key: 'why', icon: <QuestionCircleOutlined aria-hidden />, label: 'Why this category?', onClick: open('why') },
            ]}
          />
          <DeleteButton
            label={`Delete ${transaction.payee}`}
            warning={deleteWarning(transaction, context.accounts)}
            onConfirm={() => {
              context.actions.remove(transaction);
            }}
          />
        </Flex>
      </td>
    </tr>
  );
}

/** A day's transfers as one entry: how many, with which accounts, and what they come to. Pressing its name lists them under it. */
export function TransfersRow({
  date,
  transfers,
  open,
  onToggle,
  context,
}: {
  date: string;
  transfers: Transaction[];
  open: boolean;
  onToggle: () => void;
  context: RowContext;
}) {
  const label = `${String(transfers.length)} transfers`;
  const chosen = transfers.filter((transfer) => context.picked.has(transfer.id)).length;
  const allChosen = chosen === transfers.length;
  const choose = (on: boolean) => {
    transfers.forEach((transfer) => {
      context.onPick(transfer.id, on);
    });
  };
  const others = new Set(transfers.map((transfer) => transfer.transferAccountId && context.accountName.get(transfer.transferAccountId)));
  return (
    <>
      <tr
        data-testid={`transfers-${date}`}
        className="tx-transfers"
        {...pressableRow(() => {
          choose(!allChosen);
        })}
      >
        <td className="c-pick">
          <Checkbox
            aria-label={`Choose ${label} on ${formatDate(date)}`}
            checked={allChosen}
            indeterminate={chosen > 0 && !allChosen}
            onChange={(event) => {
              choose(event.target.checked);
            }}
          />
        </td>
        <td className="c-date" style={{ whiteSpace: 'nowrap' }}>
          {formatDate(date)}
        </td>
        {context.showAccount && <td className="hide-narrow" />}
        <td className="c-payee">
          <PlainButton aria-expanded={open} aria-label={`${label} on ${formatDate(date)}`} onClick={onToggle}>
            {open ? <DownOutlined aria-hidden /> : <RightOutlined aria-hidden />} {label}
          </PlainButton>
        </td>
        <td className="c-cat hide-narrow">{[...others].filter(Boolean).join(', ')}</td>
        <td className="num c-amt">
          <Amount value={transfers.reduce((total, transfer) => total + transfer.amount, 0)} />
        </td>
        {/* Other transactions can come between them, so no one balance follows them all. */}
        {context.showBalance && <td className="c-bal" />}
        <td className="c-act" />
      </tr>
      {open && transfers.map((transfer) => <TransactionRow key={transfer.id} transaction={transfer} context={context} inGroup />)}
    </>
  );
}
