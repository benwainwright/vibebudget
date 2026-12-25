import { FormButtons } from './FormButtons/FormButtons.tsx';
import { RestOfPayment } from './RestOfPayment/RestOfPayment.tsx';
import { OnTopButton } from './OnTopButton/OnTopButton.tsx';
import { PaymentPart } from './PaymentPart/PaymentPart.tsx';

import { DateAndAmount } from './DateAndAmount/DateAndAmount.tsx';
import { type ExpectedPayment } from '@budget/core';

import { Flex } from 'antd';
import { Muted } from '../../Muted/Muted.tsx';

import { useChangeForm } from './useChangeForm.ts';

export interface Line {
  categoryId: string | null;
  amount: string;
}

export const isChanged = ({ date, due, amount, usual, splits }: ExpectedPayment) =>
  date !== due || amount !== usual.amount || splits.length > 0;

export interface ChangeFormProperties {
  readonly payment: ExpectedPayment;
  readonly onDone: () => void;
}

export function ChangeForm({ payment, onDone }: ChangeFormProperties) {
  const {
    due,
    isComesIn,
    sign,
    date,
    setDate,
    amountText,
    setAmountText,
    restTo,
    setRestTo,
    lines,
    setLines,
    picker,
    isBlank,
    size,
    sizes,
    rest,
    isSplit,
    isValid,
    onTop,
    change,
    finish,
    submit,
  } = useChangeForm({ payment, onDone });

  return (
    <form onSubmit={submit} aria-label="Change this payment">
      <Flex vertical gap={16}>
        <Muted>Only this payment changes. Later ones stay as scheduled.</Muted>
        <DateAndAmount
          date={date}
          setDate={setDate}
          due={due}
          isComesIn={isComesIn}
          amountText={amountText}
          setAmountText={setAmountText}
          isBlank={isBlank}
          size={size}
        />
        {lines.map((line, index) => (
          <PaymentPart
            key={index}
            picker={picker}
            change={change}
            sizes={sizes}
            setLines={setLines}
            lines={lines}
            index={index}
            line={line}
          />
        ))}
        <OnTopButton onTop={onTop} setAmountText={setAmountText} />
        <RestOfPayment isSplit={isSplit} picker={picker} restTo={restTo} setRestTo={setRestTo} isBlank={isBlank} rest={rest} sign={sign} />
        <FormButtons setLines={setLines} lines={lines} isSplit={isSplit} isValid={isValid} finish={finish} payment={payment} />
      </Flex>
    </form>
  );
}
