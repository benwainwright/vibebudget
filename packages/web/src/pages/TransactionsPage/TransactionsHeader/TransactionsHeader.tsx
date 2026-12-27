import { PlusOutlined } from '@ant-design/icons';
import { hasText } from '@budget/core';
import { Button } from 'antd';
import type { ReactNode } from 'react';
import { HeaderBalance } from '#src/components/domain/monzo/HeaderBalance.tsx';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';
import type { useShownAccount } from '#src/pages/TransactionsPage/useShownAccount.ts';
import { useTransactionsHeader } from './useTransactionsHeader.ts';

interface TransactionsHeaderProperties {
  readonly shown: ReturnType<typeof useShownAccount>;
  readonly beside: ReactNode;
}

export function TransactionsHeader({ shown, beside }: TransactionsHeaderProperties) {
  const { title, isWide, canAdd, add } = useTransactionsHeader(shown);
  return (
    <PageHeader
      title={title}
      beside={beside}
      extra={
        <>
          {hasText(shown.accountId) && <HeaderBalance account={shown.account} />}
          {isWide && (
            <Button
              type="primary"
              icon={<PlusOutlined aria-hidden />}
              disabled={!canAdd}
              onClick={add}
            >
              Add transaction
            </Button>
          )}
        </>
      }
    />
  );
}
