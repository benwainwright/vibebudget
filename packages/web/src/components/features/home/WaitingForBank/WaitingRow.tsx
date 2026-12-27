import { ClockCircleOutlined } from '@ant-design/icons';
import type { Transaction } from '@budget/core';
import { Flex } from 'antd';
import { formatDate } from '#src/lib/format.ts';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { Muted } from '#src/components/core/Muted.tsx';

interface WaitingRowProperties {
  readonly transaction: Transaction;
  readonly category: string;
  readonly account: string;
  readonly onOpen: () => void;
}

export function WaitingRow({ transaction, category, account, onOpen }: WaitingRowProperties) {
  const { payee, date, amount } = transaction;
  return (
    <div role="listitem">
      <button
        type="button"
        className="picker-option"
        onClick={onOpen}
        data-testid={`waiting-${payee}`}
      >
        <Flex gap={10} align="center">
          <ClockCircleOutlined aria-hidden style={{ color: '#fa8c16' }} />
          <Flex vertical gap={0}>
            <span>{payee}</span>
            <Muted small>
              {category} · {formatDate(date)} · {account}
            </Muted>
          </Flex>
        </Flex>
        <Amount value={amount} />
      </button>
    </div>
  );
}
