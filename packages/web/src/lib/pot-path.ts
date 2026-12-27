import type { Account } from '@budget/core';

type PotOfAccount = NonNullable<Account['pot']>;

export const potPath = ({ accountId, potId }: Pick<PotOfAccount, 'accountId' | 'potId'>) =>
  `/pots/${accountId}/${potId}`;
