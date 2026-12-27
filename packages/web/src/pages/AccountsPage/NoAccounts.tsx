import { Button } from 'antd';
import { EmptyPage } from '#src/components/core/EmptyPage.tsx';
import type { useAccountsPage } from './useAccountsPage.ts';

type NoAccountsProperties = Readonly<Pick<ReturnType<typeof useAccountsPage>, 'setAdding'>>;

export function NoAccounts({ setAdding }: NoAccountsProperties) {
  return (
    <EmptyPage
      action={
        <Button
          onClick={() => {
            setAdding('account');
          }}
        >
          Add your first account
        </Button>
      }
    >
      Accounts show here once you link Monzo or add them by hand.
    </EmptyPage>
  );
}
