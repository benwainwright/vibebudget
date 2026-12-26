import { PlusOutlined } from '@ant-design/icons';
import { Button, Flex } from 'antd';
import type { ReactNode } from 'react';
import { PageHeader } from '#src/components/PageHeader/PageHeader.tsx';
import type { useShownAccount } from '#src/pages/TransactionsPage/useShownAccount.ts';
import { useTransactionsHeader } from './useTransactionsHeader.ts';

interface TransactionsHeaderProperties {
  readonly shown: ReturnType<typeof useShownAccount>;
  readonly children: ReactNode;
}

export function TransactionsHeader({ shown, children }: TransactionsHeaderProperties) {
  const { title, isWide, canAdd, add } = useTransactionsHeader(shown);
  return (
    <PageHeader
      title={title}
      hasExtraBelow={!isWide}
      extra={
        <Flex gap={16} align="center">
          {children}
          {isWide && (
            <Button type="primary" icon={<PlusOutlined aria-hidden />} disabled={!canAdd} onClick={add}>
              Add transaction
            </Button>
          )}
        </Flex>
      }
    />
  );
}
