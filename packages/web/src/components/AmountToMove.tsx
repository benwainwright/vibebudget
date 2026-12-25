import { definedOnly } from '@budget/core';
import { Flex, Input } from 'antd';
import type { ReactNode } from 'react';

interface AmountToMoveProperties {
  readonly id: string;
  readonly value: string;
  readonly wrong: boolean;
  readonly onChange: (text: string) => void;
  readonly children: ReactNode;
}

export function AmountToMove({ id, value, wrong, onChange, children }: AmountToMoveProperties) {
  return (
    <Flex vertical gap={4}>
      <label htmlFor={id} style={{ fontWeight: 500 }}>
        Amount to move
      </label>
      <Input
        id={id}
        size="large"
        inputMode="decimal"
        prefix="£"
        value={value}
        onChange={(event) => {
          onChange(event.currentTarget.value);
        }}
        {...definedOnly({ status: wrong ? 'error' : undefined })}
      />
      {children}
    </Flex>
  );
}
