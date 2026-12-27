import { messageOf } from '@budget/core';
import { logEvent } from '#src/log.ts';
import type { PotSync } from '#src/pot-sync/pot-sync.ts';
import type { PotSyncResult } from '#src/pot-sync/types.ts';
import type { ImportedTransaction } from '#src/repository/shared.ts';

const movesIn = ({ made }: PotSyncResult) =>
  made.map(({ potId, amount, status, error }) => ({ pot: potId, amount, status, error }));

function outcomeOf({ busy, plan }: PotSyncResult): string {
  if (busy === true) {
    return 'Didn’t repay a payment: another pot sync was still going';
  }
  return plan && plan.overspent.length > 0
    ? 'Didn’t repay a payment yet: a category is overspent'
    : 'Repaid a payment from its pot';
}

interface RepayFromPotInput {
  pots: PotSync;
  accountId: string;
  importedTransaction: ImportedTransaction;
}

export async function repayFromPot({
  pots,
  accountId,
  importedTransaction: { importId, potId = null },
}: RepayFromPotInput): Promise<void> {
  const about = { account: accountId, transaction: importId };
  try {
    const result = await pots.repay({ accountId, importId, potId });
    if (!result) {
      return;
    }
    logEvent({
      area: 'pots',
      message: outcomeOf(result),
      details: { ...about, moves: movesIn(result) },
    });
  } catch (error) {
    logEvent({
      area: 'pots',
      message: 'Couldn’t repay a payment from its pot',
      details: { ...about, error: messageOf(error) },
    });
  }
}
