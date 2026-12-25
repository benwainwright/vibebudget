import { SPLIT_CATEGORY_ID, toDecimalString, toIsoDate, type Account, type Minor, type Transaction } from '@budget/core';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Flex, Input, Segmented, Spin, Typography } from 'antd';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { client, unwrap } from '../api.ts';
import { CategoryPicker } from '../components/CategoryPicker.tsx';
import { PayeeField } from '../components/PayeeField.tsx';
import { FocusOnceOpen, SlideIn, useRoutePanel } from '../components/SlideIn.tsx';
import { money, parseMoneyInput } from '../format.ts';
import { notifySuccess } from '../notify.ts';
import { useAccounts, useAwaiting, useOptimistic, usePairOptions } from '../queries.ts';
import { Field, Muted, SelectField, TextField } from '../ui.tsx';

/** What a hand-entered transaction changes on screen. */
export const HAND_ENTRY_AFFECTS = [['transactions'], ['accounts'], ['budget'], ['awaiting'], ['pending'], ['dashboard'], ['payees']];

interface Part {
  categoryId: string | null;
  amount: string;
  payee: string;
}

const emptyPart = (): Part => ({ categoryId: null, amount: '', payee: '' });

/** The account a new transaction goes in: the first open one the bank sends transactions for, or else the first open one. */
export function defaultAccount(accounts: readonly Account[]): Account | undefined {
  const open = accounts.filter((account) => !account.closed && account.onBudget);
  return open.find((account) => account.bank !== null) ?? open[0];
}

/** A positive amount typed in, or null when it isn't one. */
const positive = (text: string): Minor | null => {
  const amount = parseMoneyInput(text);
  return amount !== null && amount > 0 ? amount : null;
};

interface Props {
  accounts: Account[];
  onDone: () => void;
  /** Pairing a split with the bank's transaction: its parts must add up to the bank's amount. */
  pairing?: { typed: Transaction; bank: Transaction };
}

/** The form itself, once the accounts (and anything being paired) have loaded. */
function HandEntryForm({ accounts, pairing, onDone }: Props) {
  const typed = pairing?.typed;
  const [direction, setDirection] = useState<'out' | 'in'>(typed && typed.amount > 0 ? 'in' : 'out');
  const [amount, setAmount] = useState(typed ? toDecimalString(Math.abs(pairing.bank.amount)) : '');
  const [payee, setPayee] = useState(typed?.payee ?? '');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [date, setDate] = useState(toIsoDate(new Date()));
  const [params] = useSearchParams();
  // Opened from an account's transactions, it starts in that account.
  const [accountId, setAccountId] = useState<string | null>(
    accounts.find((account) => account.id === params.get('account'))?.id ?? defaultAccount(accounts)?.id ?? null,
  );
  const [note, setNote] = useState('');
  const [parts, setParts] = useState<Part[]>(
    typed?.splits.map((split) => ({ categoryId: split.categoryId, amount: toDecimalString(Math.abs(split.amount)), payee: split.payee })) ??
      [],
  );
  const [tried, setTried] = useState(false);
  const sign = direction === 'out' ? -1 : 1;
  const splitting = parts.length > 0;

  const total = positive(amount);
  const partAmounts = parts.map((part) => positive(part.amount));
  const split = partAmounts.reduce<number>((sum, part) => sum + (part ?? 0), 0);
  const left = (total ?? 0) - split;

  const problems = {
    amount: total === null ? 'Enter how much it was' : undefined,
    payee: payee.trim() === '' ? 'Who was it paid to?' : undefined,
    category: !splitting && categoryId === null ? 'Choose a category' : undefined,
    parts: parts.map((part, index) => ({
      category: part.categoryId === null ? 'Choose a category' : undefined,
      amount: partAmounts[index] === null ? 'Enter how much' : undefined,
    })),
    left: splitting && total !== null && left !== 0 ? (left > 0 ? `${money(left)} still to split` : `${money(-left)} too much`) : undefined,
    account: accountId === null ? 'Choose an account' : undefined,
  };
  const valid =
    !problems.amount &&
    !problems.payee &&
    !problems.category &&
    !problems.left &&
    !problems.account &&
    problems.parts.every((part) => !part.category && !part.amount);

  const add = useOptimistic({
    mutationFn: () =>
      unwrap(
        client.transactions['by-hand'].$post({
          json: {
            accountId: accountId as string,
            date,
            amount: sign * (total as Minor),
            payee: payee.trim(),
            note: note.trim(),
            categoryId: splitting ? null : categoryId,
            splits: parts.map((part, index) => ({
              categoryId: part.categoryId as string,
              amount: sign * (partAmounts[index] as Minor),
              payee: part.payee.trim(),
            })),
          },
        }),
      ),
    affects: HAND_ENTRY_AFFECTS,
    update: () => undefined,
  });
  const pair = useOptimistic({
    mutationFn: () =>
      unwrap(
        client.transactions[':id'].pair.$post({
          param: { id: (typed as Transaction).id },
          json: {
            bankTransactionId: (pairing as NonNullable<Props['pairing']>).bank.id,
            splits: parts.map((part, index) => ({
              categoryId: part.categoryId as string,
              amount: sign * (partAmounts[index] as Minor),
              payee: part.payee.trim(),
            })),
          },
        }),
      ),
    affects: HAND_ENTRY_AFFECTS,
    update: () => undefined,
  });
  const saving = add.isPending || pair.isPending;

  const submit = async () => {
    setTried(true);
    if (!valid) return;
    if (pairing) {
      await pair.mutateAsync(undefined);
      notifySuccess('Paired with the bank’s transaction');
    } else {
      const saved = await add.mutateAsync(undefined);
      notifySuccess(
        saved.pendingImportId
          ? 'Added, and paired with a payment the bank hasn’t settled yet. It counts once the payment settles.'
          : saved.awaitingBank
            ? 'Added. It waits on the home page until the bank’s transaction pairs with it.'
            : saved.source === 'bank'
              ? 'Added, and paired with the bank’s transaction'
              : 'Added',
      );
    }
    onDone();
  };

  const show = (problem: string | undefined) => (tried ? problem : undefined);
  const changePart = (index: number, change: Partial<Part>) => {
    setParts(parts.map((part, at) => (at === index ? { ...part, ...change } : part)));
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit().catch(() => undefined);
      }}
    >
      <Flex vertical gap={16}>
        {pairing && (
          <Alert
            type="info"
            showIcon
            title={`The bank says ${money(Math.abs(pairing.bank.amount))}, not ${money(Math.abs(pairing.typed.amount))}`}
            description="Change the parts so they add up to the bank’s amount, then pair them."
          />
        )}
        {!pairing && (
          <Segmented
            block
            aria-label="Money in or out"
            value={direction}
            onChange={(value) => {
              setDirection(value as 'out' | 'in');
            }}
            options={[
              { value: 'out', label: 'Paid out' },
              { value: 'in', label: 'Paid in' },
            ]}
          />
        )}
        <div className="big-amount">
          <FocusOnceOpen>
            <TextField
              label="Amount"
              value={amount}
              onChange={setAmount}
              inputMode="decimal"
              placeholder="0.00"
              disabled={pairing !== undefined}
              error={show(problems.amount)}
            />
          </FocusOnceOpen>
        </div>
        {pairing ? (
          <TextField label="Paid to" value={payee} onChange={setPayee} disabled />
        ) : (
          <PayeeField label="Paid to" value={payee} onChange={setPayee} error={show(problems.payee)} />
        )}
        {!splitting && (
          <CategoryPicker
            label="Category"
            value={categoryId}
            onChange={setCategoryId}
            income={direction === 'in'}
            error={show(problems.category)}
          />
        )}
        {splitting && (
          <Flex vertical gap={12}>
            <Typography.Text strong>Split between</Typography.Text>
            {parts.map((part, index) => (
              <Card key={index} size="small" data-testid={`part-${String(index + 1)}`}>
                <Flex vertical gap={12}>
                  <CategoryPicker
                    label={`Category for part ${String(index + 1)}`}
                    value={part.categoryId}
                    onChange={(id) => {
                      changePart(index, { categoryId: id });
                    }}
                    income={direction === 'in'}
                    error={show(problems.parts[index]?.category)}
                  />
                  <Flex gap={8} align="flex-end">
                    <div style={{ flex: 1 }}>
                      <TextField
                        label={`Amount for part ${String(index + 1)}`}
                        value={part.amount}
                        onChange={(value) => {
                          changePart(index, { amount: value });
                        }}
                        inputMode="decimal"
                        placeholder={left > 0 ? toDecimalString(left) : '0.00'}
                        error={show(problems.parts[index]?.amount)}
                      />
                    </div>
                    {!pairing && (
                      <Button
                        aria-label={`Remove part ${String(index + 1)}`}
                        icon={<DeleteOutlined aria-hidden />}
                        onClick={() => {
                          setParts(parts.length <= 2 ? [] : parts.filter((_, at) => at !== index));
                        }}
                      />
                    )}
                  </Flex>
                  <TextField
                    label={`Paid to, for part ${String(index + 1)}`}
                    value={part.payee}
                    onChange={(value) => {
                      changePart(index, { payee: value });
                    }}
                    placeholder={payee || 'The same as above'}
                  />
                </Flex>
              </Card>
            ))}
            <Typography.Text type={problems.left ? 'danger' : 'secondary'} data-testid="split-left">
              {problems.left ?? 'The parts add up'}
            </Typography.Text>
          </Flex>
        )}
        {!pairing && (
          <Button
            icon={<PlusOutlined aria-hidden />}
            onClick={() => {
              setParts(
                splitting
                  ? [...parts, emptyPart()]
                  : [{ categoryId, amount: total === null ? '' : toDecimalString(total), payee: '' }, emptyPart()],
              );
            }}
          >
            {splitting ? 'Add another part' : 'Split between categories or payees'}
          </Button>
        )}
        {!pairing && (
          <>
            <Field label="Date">
              {(id) => (
                <Input
                  id={id}
                  type="date"
                  value={date}
                  max="9999-12-31"
                  onChange={(event) => event.currentTarget.value && setDate(event.currentTarget.value)}
                />
              )}
            </Field>
            <SelectField
              label="Account"
              value={accountId}
              onChange={setAccountId}
              // Tracking accounts too, such as a pension's growth, after the ones on the budget.
              options={accounts
                .filter((account) => !account.closed)
                .sort((a, b) => Number(b.onBudget) - Number(a.onBudget))
                .map((account) => ({ value: account.id, label: account.name }))}
              error={show(problems.account)}
            />
            <TextField label="Note" value={note} onChange={setNote} placeholder="Optional" />
          </>
        )}
        <Button type="primary" htmlType="submit" size="large" block loading={saving}>
          {pairing ? 'Pair with the bank’s transaction' : 'Add transaction'}
        </Button>
        {!pairing && (
          <Muted small>
            In an account the bank sends transactions for, it waits on the home page until the bank’s one arrives, then the two become one:
            the bank’s amount and date, with the payee and category you chose.
          </Muted>
        )}
      </Flex>
    </form>
  );
}

/**
 * Slides in to add a transaction, over the page it was opened from. With ?pair=<id>&with=<bank
 * id>, it changes the parts of a split so they add up to the bank's amount,
 * then pairs them.
 */
export function AddTransactionPage() {
  const panel = useRoutePanel();
  const [params] = useSearchParams();
  const pairId = params.get('pair');
  const bankId = params.get('with');
  const accounts = useAccounts();
  const awaiting = useAwaiting();
  const options = usePairOptions(pairId);
  const typed = awaiting.data?.find((transaction) => transaction.id === pairId);
  const bank = options.data?.find((transaction) => transaction.id === bankId);
  const loading = !accounts.data || (pairId !== null && (awaiting.isPending || options.isPending));
  const error = accounts.error ?? (pairId === null ? null : (awaiting.error ?? options.error));

  return (
    <SlideIn {...panel} title={pairId ? 'Change the split' : 'Add a transaction'}>
      {error && <Alert type="error" title={error.message} />}
      {loading && !error && (
        <Flex justify="center">
          <Spin />
        </Flex>
      )}
      {!loading && pairId !== null && (!typed || !bank || typed.categoryId !== SPLIT_CATEGORY_ID) && (
        <Alert type="warning" title="That transaction has been paired already, or the bank’s one is no longer there." />
      )}
      {!loading &&
        accounts.data &&
        (pairId === null ? (
          <HandEntryForm accounts={accounts.data} onDone={panel.onClose} />
        ) : (
          typed &&
          bank &&
          typed.categoryId === SPLIT_CATEGORY_ID && (
            <HandEntryForm accounts={accounts.data} pairing={{ typed, bank }} onDone={panel.onClose} />
          )
        ))}
    </SlideIn>
  );
}
