import { useParams } from 'react-router';
import { useAccounts, useCategories } from '../../queries/use-queries.ts';

interface InPot {
  name: string;
  potId: string | null;
}

export function usePotPage() {
  const { accountId, potId } = useParams() as { accountId: string; potId: string };
  const accounts = useAccounts();
  const { data: categories } = useCategories();
  const pot = accounts.data?.find((account) => account.pot?.accountId === accountId && account.pot.potId === potId);
  const kept: InPot[] = categories ? [...categories.groups, ...categories.categories] : [];
  const holds = kept.filter((item) => item.potId === potId).map(({ name }) => name);
  return { accounts, categories, pot, holds };
}
