import { INCOME_CATEGORY_ID, type Account, type Category, type CategoryGroup } from '@budget/core';
import { Alert, Flex, Spin, Typography } from 'antd';
import { useState } from 'react';
import { useParams } from 'react-router';
import { client, unwrap } from '../api.ts';
import { updateList } from '../cache.ts';
import { categoryOptions } from '../components/CategorySelect.tsx';
import { useAccounts, useCategories, useOptimistic } from '../queries.ts';
import { Amount, Muted, PageHeader, SelectField, SwitchField } from '../ui.tsx';
import { TransactionsPage } from './transactions/TransactionsPage.tsx';

/** For a pot you can't spend from, such as Monzo's investment round-ups: makes money put in it count as spent on a category. */
function PotSpending({ pot, groups, categories }: { pot: Account; groups: CategoryGroup[]; categories: Category[] }) {
  const spentOn = pot.pot?.spentOn ?? null;
  // On, but with no category chosen yet, so nothing's saved.
  const [choosing, setChoosing] = useState(false);
  const save = useOptimistic({
    mutationFn: (categoryId: string | null) =>
      unwrap(client.accounts[':id']['spent-on'].$put({ param: { id: pot.id }, json: { categoryId } })),
    scope: 'pot-spending',
    // Its moves get the category, and it joins or leaves the budget.
    affects: [['accounts'], ['budget'], ['transactions'], ['dashboard'], ['pots']],
    update: (queryClient, categoryId) => {
      updateList<Account>(queryClient, ['accounts'], (accounts) =>
        accounts.map((account) =>
          account.id === pot.id && account.pot
            ? { ...account, onBudget: categoryId === null, pot: { ...account.pot, spentOn: categoryId } }
            : account,
        ),
      );
    },
  });
  const on = choosing || spentOn !== null;
  return (
    <Flex vertical gap={12}>
      <SwitchField
        label="Money put in here is spent"
        description="For a pot you can’t take money out of yourself, such as Monzo’s investment round-ups."
        checked={on}
        onChange={(checked) => {
          setChoosing(checked);
          if (!checked && spentOn !== null) save.mutate(null);
        }}
      />
      {on && (
        <SelectField
          label="Spent on"
          placeholder="Choose a category"
          showSearch
          value={spentOn}
          options={categoryOptions(groups, categories).filter((group) => group.options[0]?.value !== INCOME_CATEGORY_ID)}
          onChange={(categoryId) => {
            save.mutate(categoryId);
          }}
          style={{ maxWidth: 320 }}
        />
      )}
    </Flex>
  );
}

/**
 * A pot: an account of its own, what in the budget it holds money for, and
 * its ledger, where money moved between it and its account shows as transfers.
 */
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
      {/* One that holds the budget's money can't also spend it. */}
      {holds.length === 0 && categories.data && <PotSpending key={pot.id} pot={pot} {...categories.data} />}
      <TransactionsPage pot={pot.id} />
    </Flex>
  );
}
