import type { Account } from '@budget/core';
import { Link } from 'react-router';
import { Flex, Tag } from 'antd';
import { Muted } from '../../../components/Muted/Muted.tsx';
import { TYPE_LABELS } from '../account-types.ts';
import { BankStatus } from '../BankStatus/BankStatus.tsx';
import type { useAccountsPage } from '../useAccountsPage.ts';

interface AccountNameProperties extends Pick<ReturnType<typeof useAccountsPage>, 'isNarrow'> {
  readonly account: Account;
}

export function AccountName({ isNarrow, account }: Readonly<AccountNameProperties>) {
  return (
    <>
      <Link to={`/transactions?accountId=${account.id}`}>{account.name}</Link>
      <Flex gap={4} align="center" wrap>
        <Muted small>{TYPE_LABELS[account.type]}</Muted>
        {!account.onBudget && <Tag>Tracking</Tag>}
        {account.closed && <Tag>Closed</Tag>}
        {account.hidden && <Tag>Hidden</Tag>}
      </Flex>
      {isNarrow && (
        <div style={{ marginTop: 4 }}>
          <BankStatus account={account} />
        </div>
      )}
    </>
  );
}
