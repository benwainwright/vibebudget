import type { Transaction } from '@budget/core';
import { Flex } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { formatDate } from '#src/lib/format.ts';
import { getPayeeName } from '#src/lib/payee-name.ts';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import type { useSettle } from './useSettle.ts';

interface SettleOptionProperties extends Pick<ReturnType<typeof useSettle>, 'choose' | 'accountName'> {
  readonly option: Transaction;
}

export function SettleOption({ choose, accountName, option }: Readonly<SettleOptionProperties>) {
  return (
    <div role="listitem">
      <button
        type="button"
        className="picker-option"
        onClick={() => {
          choose(option.id);
        }}
        data-testid={`option-${getPayeeName(option)}`}
      >
        <Flex vertical gap={0}>
          <span>{getPayeeName(option)}</span>
          <Muted small>
            {formatDate(option.date)} · {accountName(option.accountId)}
          </Muted>
        </Flex>
        <Amount value={option.amount} />
      </button>
    </div>
  );
}
