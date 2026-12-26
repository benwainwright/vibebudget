import { useQueryClient } from '@tanstack/react-query';
import { queries } from '#src/queries/queries.ts';
import { useAccounts } from '#src/queries/use-queries.ts';
import { quietly } from '#src/lib/quietly.ts';

export function useAccountLinks() {
  const queryClient = useQueryClient();
  const accounts = (useAccounts().data ?? []).filter((account) => !account.closed && !account.hidden && !account.pot);
  const warm = (accountId: string) => {
    void quietly(queryClient.infiniteQuery(queries.transactions({ accountId })));
    void quietly(queryClient.query(queries.pending(accountId)));
  };
  return { accounts, warm };
}
