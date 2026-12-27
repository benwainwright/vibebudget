import { Flex } from 'antd';
import type { ReactNode } from 'react';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { Muted } from '#src/components/core/Muted.tsx';

interface PairOptionProperties {
  readonly name: ReactNode;
  readonly detail: ReactNode;
  readonly amount: number;
  readonly testId: string;
  readonly disabled?: boolean;
  readonly onChoose: () => void;
}

export function PairOption({
  name,
  detail,
  amount,
  testId,
  disabled = false,
  onChoose,
}: PairOptionProperties) {
  return (
    <div role="listitem">
      <button
        type="button"
        className="picker-option"
        disabled={disabled}
        onClick={onChoose}
        data-testid={testId}
      >
        <Flex vertical gap={0}>
          <span>{name}</span>
          <Muted small>{detail}</Muted>
        </Flex>
        <Amount value={amount} />
      </button>
    </div>
  );
}
