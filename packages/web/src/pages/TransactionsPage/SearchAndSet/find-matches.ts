import { hasText, MAX_BULK_TRANSACTIONS, type Transaction } from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { SEARCH_PARAMETER } from '#src/queries/transaction-filters.ts';

const MOST_AT_ONCE = '500';

interface FindMatchesInput {
  readonly query: string;
  readonly accountId: string | undefined;
}

export async function findMatches({ query, accountId }: FindMatchesInput): Promise<Transaction[]> {
  const found: Transaction[] = [];
  let cursor: string | null = null;
  do {
    const page: { items: Transaction[]; nextCursor: string | null } = await unwrap(
      client.transactions.$get({
        query: {
          [SEARCH_PARAMETER]: query,
          limit: MOST_AT_ONCE,
          ...(hasText(accountId) && { accountId }),
          ...(cursor !== null && { cursor }),
        },
      }),
    );
    found.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor !== null && found.length <= MAX_BULK_TRANSACTIONS);
  return found;
}
