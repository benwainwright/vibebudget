import { requirePresent } from '@budget/core';
import { useParams } from 'react-router';
import { useAccounts } from '#src/queries/use-queries.ts';

export function usePotPage() {
  const parameters = useParams();
  const accountId = requirePresent(parameters['accountId']);
  const potId = requirePresent(parameters['potId']);
  const accounts = useAccounts();
  const pot = accounts.data?.find((account) => account.pot?.accountId === accountId && account.pot.potId === potId);
  return { accounts, pot };
}
