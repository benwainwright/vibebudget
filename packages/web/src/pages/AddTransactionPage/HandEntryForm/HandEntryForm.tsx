import { AccountField } from './AccountField/AccountField.tsx';
import { DateField } from './DateField/DateField.tsx';
import { AddPartButton } from './AddPartButton/AddPartButton.tsx';
import { SplitParts } from './SplitParts/SplitParts.tsx';

import { PaidTo } from './PaidTo/PaidTo.tsx';
import { BigAmount } from './BigAmount/BigAmount.tsx';
import { DirectionChoice } from './DirectionChoice/DirectionChoice.tsx';
import { type Account, type Transaction } from '@budget/core';

import { money } from '../../../lib/format.ts';

import { Flex, Alert, Button } from 'antd';

import { TextField } from '../../../components/TextField/TextField.tsx';

import { CategoryPicker } from '../../../components/CategoryPicker/CategoryPicker.tsx';

import { Muted } from '../../../components/Muted/Muted.tsx';
import { useHandEntryForm } from './useHandEntryForm.ts';

export interface Part {
  categoryId: string | null;
  amount: string;
  payee: string;
}

export interface Properties {
  readonly accounts: Account[];
  readonly onDone: () => void;
  readonly pairing?: { readonly typed: Transaction; readonly bank: Transaction } | undefined;
}

export function HandEntryForm({ accounts, pairing, onDone }: Properties) {
  const {
    direction,
    setDirection,
    amount,
    setAmount,
    payee,
    setPayee,
    categoryId,
    setCategoryId,
    date,
    setDate,
    accountId,
    setAccountId,
    note,
    setNote,
    parts,
    setParts,
    isSplitting,
    total,
    left,
    problems,
    isSaving,
    submit,
    show,
    changePart,
  } = useHandEntryForm({ accounts, pairing, onDone });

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
        {!pairing && <DirectionChoice direction={direction} setDirection={setDirection} />}
        <BigAmount amount={amount} setAmount={setAmount} show={show} problems={problems} pairing={pairing} />
        <PaidTo payee={payee} setPayee={setPayee} show={show} problems={problems} pairing={pairing} />
        {!isSplitting && (
          <CategoryPicker
            label="Category"
            value={categoryId}
            onChange={setCategoryId}
            income={direction === 'in'}
            error={show(problems.category)}
          />
        )}
        {isSplitting && (
          <SplitParts
            parts={parts}
            changePart={changePart}
            direction={direction}
            show={show}
            problems={problems}
            left={left}
            setParts={setParts}
            payee={payee}
            pairing={pairing}
          />
        )}
        {!pairing && <AddPartButton setParts={setParts} isSplitting={isSplitting} parts={parts} categoryId={categoryId} total={total} />}
        {!pairing && (
          <>
            <DateField date={date} setDate={setDate} />
            <AccountField accountId={accountId} setAccountId={setAccountId} show={show} problems={problems} accounts={accounts} />
            <TextField label="Note" value={note} onChange={setNote} placeholder="Optional" />
          </>
        )}
        <Button type="primary" htmlType="submit" size="large" block loading={isSaving}>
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
