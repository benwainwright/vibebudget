import { PlusOutlined } from '@ant-design/icons';
import type { Account } from '@budget/core';
import { Button, Flex } from 'antd';
import type { ReactNode } from 'react';
import { PageHeader } from '../../../components/PageHeader.tsx';
import { useTransactionsHeader } from './useTransactionsHeader.ts';

interface TransactionsHeaderProperties {
  readonly account: Account | undefined;
  readonly children: ReactNode;
}

export function TransactionsHeader({ account, children }: TransactionsHeaderProperties) {
  const { canAdd, add } = useTransactionsHeader(account);
  return (
    <PageHeader
      title={account ? account.name : 'All transactions'}
      extra={
        <Flex gap={16} align="center">
          {children}
          {canAdd && (
            <Button type="primary" icon={<PlusOutlined aria-hidden />} onClick={add}>
              Add transaction
            </Button>
          )}
        </Flex>
      }
    />
  );
}
