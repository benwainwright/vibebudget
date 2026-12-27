import { Flex } from 'antd';
import type { ReactNode } from 'react';
import { Muted } from '#src/components/core/Muted.tsx';
import { SearchBox } from '#src/components/core/SearchBox.tsx';

interface FindCategoryProperties {
  readonly found: number;
  readonly value: string;
  readonly onChange: (text: string) => void;
  readonly children: ReactNode;
}

export function FindCategory({ found, value, onChange, children }: FindCategoryProperties) {
  return (
    <Flex vertical gap={4}>
      <SearchBox what="categories" found={found} value={value} onChange={onChange} />
      <Muted small>{children}</Muted>
    </Flex>
  );
}
