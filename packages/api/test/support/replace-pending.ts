import type { ImportedTransaction } from '#src/repository/shared.ts';
import { toPending } from '#src/repository/pending.ts';
import type { Repository } from '#src/repository/repository.ts';

export async function replacePending(
  { repository, accountId }: { repository: Repository; accountId: string },
  payments: readonly ImportedTransaction[],
): Promise<void> {
  const waiting = await repository.pending.listPending();
  await repository.pending.dropUnlisted({
    since: '',
    known: waiting.filter((payment) => payment.accountId === accountId),
    listed: payments,
  });
  await repository.imports.importNew(
    accountId,
    payments.map((payment) => toPending(payment)),
  );
}
