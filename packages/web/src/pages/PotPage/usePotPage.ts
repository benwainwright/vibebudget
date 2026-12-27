import { isAwaited } from '#src/lib/is-awaited.ts';
import { required } from '@budget/core';
import { useParams } from 'react-router';
import { useAccounts, useCategories } from '#src/queries/use-queries.ts';

interface InPot {
  name: string;
  potId: string | null;
}

export function usePotPage() {
  const parameters = useParams();
  const accountId = required(parameters['accountId']);
  const potId = required(parameters['potId']);
  const accounts = useAccounts();
  const known = useCategories();
  const categories = known.data;
  const pot = accounts.data?.find(
    (account) => account.pot?.accountId === accountId && account.pot.potId === potId,
  );
  const kept: InPot[] = categories ? [...categories.groups, ...categories.categories] : [];
  const holds = kept.filter((item) => item.potId === potId).map(({ name }) => name);
  return { accounts, categories, pot, holds, isLoading: accounts.isPending || isAwaited(known) };
}
