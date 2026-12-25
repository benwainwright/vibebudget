import type { ReactNode } from 'react';
import { PageHeader } from '../../../components/PageHeader/PageHeader.tsx';
import { Flex, Button } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import type { useTransactionsPage } from '../useTransactionsPage.ts';

interface TransactionsHeaderProperties extends Pick<
  ReturnType<typeof useTransactionsPage>,
  'account' | 'screens' | 'accounts' | 'navigate' | 'panel'
> {
  readonly collapseSwitch: ReactNode;
}

export function TransactionsHeader({
  account,
  screens,
  accounts,
  navigate,
  panel,
  collapseSwitch,
}: Readonly<TransactionsHeaderProperties>) {
  return (
    <PageHeader
      title={account ? account.name : 'All transactions'}
      extra={
        <Flex gap={16} align="center">
          {collapseSwitch}
          {screens.md !== false && accounts.data && accounts.data.length > 0 && (
            <Button
              type="primary"
              icon={<PlusOutlined aria-hidden />}
              onClick={() => navigate(account ? `/add?account=${account.id}` : '/add', { state: panel })}
            >
              Add transaction
            </Button>
          )}
        </Flex>
      }
    />
  );
}
