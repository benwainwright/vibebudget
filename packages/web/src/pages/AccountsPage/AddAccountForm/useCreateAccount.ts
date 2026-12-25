import type { Account } from '@budget/core';
import { client } from '../../../api/client.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { updateList } from '../../../cache/lists.ts';
import { temporaryId } from '../../../cache/temporary-id.ts';
import { useOptimistic } from '../../../queries/useOptimistic.ts';
import type { NewAccount } from './AddAccountForm.tsx';

const UNLINKED = { closed: false, hidden: false, currency: 'GBP', bankBalance: null, lastSyncedAt: null, bank: null, pot: null };

export function useCreateAccount() {
  return useOptimistic({
    mutationFn: (input: NewAccount) => unwrap(client.accounts.$post({ json: input })),
    affects: [['accounts'], ['budget'], ['transactions']],
    update: (queryClient, { startingBalance, ...input }) => {
      const added: Account = { id: temporaryId(), ...input, ...UNLINKED, balance: startingBalance };
      updateList<Account>({ queryClient, queryKey: ['accounts'], change: (accounts) => [...accounts, added] });
    },
  });
}
