import { Flex } from 'antd';
import type { ReactNode } from 'react';

const WIDEST_FORM = 720;

interface FormPageProperties {
  readonly children: ReactNode;
}

export function FormPage({ children }: FormPageProperties) {
  return (
    <Flex vertical gap={16} style={{ maxWidth: WIDEST_FORM }}>
      {children}
    </Flex>
  );
}
