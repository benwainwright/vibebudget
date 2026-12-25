import type { Account } from '@budget/core';
import { useOptimistic } from '../../../queries/useOptimistic.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { updateList } from '../../../cache/lists.ts';
import { Flex, Typography, Button } from 'antd';
import { money } from '../../../lib/format.ts';

export const formatDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export function BalanceCheck({ account }: { account: Account }) {
  const reconcile = useOptimistic({
    mutationFn: (id: string) => unwrap(client.accounts[':id'].reconcile.$post({ param: { id } })),
    affects: [['accounts'], ['budget'], ['transactions']],
    update: (queryClient, id) => {
      updateList<Account>({
        queryClient,
        queryKey: ['accounts'],
        change: (accounts) => accounts.map((item) => (item.id === id ? { ...item, balance: account.bankBalance as number } : item)),
      });
    },
  });
  if (account.bankBalance === null || account.bankBalance === account.balance) return null;
  return (
    <Flex vertical gap={2} align="flex-end" data-testid="balance-check">
      <Typography.Text type="warning" style={{ fontSize: 12 }} title="Transactions may be missing, deleted, or not yet sent by the bank">
        Bank says {money(account.bankBalance, account.currency)}
      </Typography.Text>
      <Button
        size="small"
        type="link"
        title="Adds a balance adjustment today, which goes to or comes out of Ready to Assign"
        onClick={() => {
          reconcile.mutate(account.id);
        }}
      >
        Match bank
      </Button>
    </Flex>
  );
}
