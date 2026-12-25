import { useParams } from 'react-router';
import { useAccounts, useCategories } from '../../queries/use-queries.ts';
import { Alert, Flex, Spin, Typography } from 'antd';
import { Muted } from '../../components/Muted/Muted.tsx';
import { PageHeader } from '../../components/PageHeader/PageHeader.tsx';
import { Amount } from '../../components/Amount/Amount.tsx';
import { PotSpending } from './PotSpending/PotSpending.tsx';
import { TransactionsPage } from '../TransactionsPage/TransactionsPage.tsx';

export function PotPage() {
  const { accountId, potId } = useParams() as { accountId: string; potId: string };
  const accounts = useAccounts();
  const categories = useCategories();

  if (accounts.error) return <Alert type="error" title={accounts.error.message} />;
  if (!accounts.data) {
    return (
      <Flex justify="center">
        <Spin size="small" />
      </Flex>
    );
  }
  const pot = accounts.data.find((account) => account.pot?.accountId === accountId && account.pot.potId === potId);
  if (!pot) return <Muted>This pot’s transactions show here after its account next syncs with the bank.</Muted>;
  const holds = [
    ...(categories.data?.groups ?? []).filter((group) => group.potId === potId).map((group) => group.name),
    ...(categories.data?.categories ?? []).filter((category) => category.potId === potId).map((category) => category.name),
  ];

  return (
    <Flex vertical gap={16}>
      <PageHeader
        title={pot.name}
        extra={
          <Typography.Text style={{ fontSize: 20 }} data-testid="pot-balance">
            <Amount value={pot.balance} currency={pot.currency} strong />
          </Typography.Text>
        }
      />
      <Muted>
        {pot.pot?.spentOn
          ? 'This pot is outside the budget: money you put in is spent, and money that comes back out returns to its category.'
          : `${holds.length > 0 ? `Holds the money budgeted for ${holds.join(', ')}.` : 'No part of the budget is kept in this pot.'} Money moved between the pot and its account shows as a transfer, here and in the account.`}
      </Muted>
      {holds.length === 0 && categories.data && <PotSpending key={pot.id} pot={pot} {...categories.data} />}
      <TransactionsPage pot={pot.id} />
    </Flex>
  );
}
