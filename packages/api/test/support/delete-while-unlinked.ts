import { eq } from 'drizzle-orm';
import * as schema from '#src/db/schema.ts';
import type { Repository } from '#src/repository/repository.ts';

export async function deleteWhileUnlinked(repository: Repository, transactionId: string): Promise<void> {
  const database = repository['database'];
  const { accountId } = await repository.transactions.getTransactionRow(transactionId);
  const where = eq(schema.accounts.id, accountId);
  const [account] = await database.select().from(schema.accounts).where(where);
  await database.update(schema.accounts).set({ bankLinkId: null }).where(where);
  await repository.transactionEdits.deleteTransaction(transactionId);
  await database.update(schema.accounts).set({ bankLinkId: account!.bankLinkId }).where(where);
}
