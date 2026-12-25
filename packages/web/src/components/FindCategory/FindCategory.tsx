import { Flex, Input } from 'antd';
import type { ReactNode } from 'react';
import { Muted } from '../Muted/Muted.tsx';

interface FindCategoryProperties {
  readonly id: string;
  readonly value: string;
  readonly onChange: (text: string) => void;
  readonly children: ReactNode;
}

export function FindCategory({ id, value, onChange, children }: FindCategoryProperties) {
  return (
    <Flex vertical gap={4}>
      <label htmlFor={id} style={{ fontWeight: 500 }}>
        Find a category
      </label>
      <Input
        id={id}
        size="large"
        allowClear
        value={value}
        onChange={(event) => {
          onChange(event.currentTarget.value);
        }}
      />
      <Muted small>{children}</Muted>
    </Flex>
  );
}
