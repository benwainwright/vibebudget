import { queryOptions } from '@tanstack/react-query';
import { unwrap } from '../api/unwrap.ts';
import { client } from '../api/client.ts';

export const accountQueries = {
  accounts: () => queryOptions({ queryKey: ['accounts'], queryFn: () => unwrap(client.accounts.$get()) }),
  me: () => queryOptions({ queryKey: ['me'], queryFn: () => unwrap(client.me.$get()) }),
  users: () => queryOptions({ queryKey: ['users'], queryFn: () => unwrap(client.users.$get()) }),
  bankStatus: () => queryOptions({ queryKey: ['bank-status'], queryFn: () => unwrap(client.bank.status.$get()) }),
  webhooks: () => queryOptions({ queryKey: ['webhooks'], queryFn: () => unwrap(client.bank.webhooks.$get()) }),
};
