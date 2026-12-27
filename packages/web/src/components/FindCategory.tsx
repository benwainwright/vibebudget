import { Flex } from 'antd';
import type { ReactNode } from 'react';
import { Muted } from './Muted.tsx';
import { SearchBox } from './SearchBox.tsx';

interface FindCategoryProperties {
  readonly value: string;
  readonly onChange: (text: string) => void;
  readonly children: ReactNode;
}

export function FindCategory({ value, onChange, children }: FindCategoryProperties) {
  return (
    <Flex vertical gap={4}>
      <SearchBox label="Search categories" value={value} onChange={onChange} />
      <Muted small>{children}</Muted>
    </Flex>
  );
}
