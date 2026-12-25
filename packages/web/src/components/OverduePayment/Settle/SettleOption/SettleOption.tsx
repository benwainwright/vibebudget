import { type Transaction, originalPayee } from '@budget/core';
import { Flex } from 'antd';
import { Muted } from '../../../Muted/Muted.tsx';
import { formatDate } from '../../../../lib/format.ts';
import { Amount } from '../../../Amount/Amount.tsx';
import type { useSettle } from '../useSettle.ts';

interface SettleOptionProperties extends Pick<ReturnType<typeof useSettle>, 'choose' | 'accountName'> {
  readonly option: Transaction;
}

export function SettleOption({ choose, accountName, option }: Readonly<SettleOptionProperties>) {
  return (
    <button
      type="button"
      role="listitem"
      className="picker-option"
      onClick={() => {
        choose(option.id);
      }}
      data-testid={`option-${originalPayee(option)}`}
    >
      <Flex vertical gap={0}>
        <span>{originalPayee(option)}</span>
        <Muted small>
          {formatDate(option.date)} · {accountName(option.accountId)}
        </Muted>
      </Flex>
      <Amount value={option.amount} />
    </button>
  );
}
