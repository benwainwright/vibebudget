import { useQueryClient } from '@tanstack/react-query';
import { queries } from '../../../queries/queries.ts';
import { useAccounts } from '../../../queries/use-queries.ts';
import { quietly } from '../../../lib/quietly.ts';

export function useAccountLinks() {
  const queryClient = useQueryClient();
  const accounts = (useAccounts().data ?? []).filter((account) => !account.closed && !account.hidden && !account.pot);
  const warm = (accountId: string) => {
    void quietly(queryClient.infiniteQuery(queries.transactions({ accountId })));
  };
  return { accounts, warm };
}
