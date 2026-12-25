import { messageOf } from '#src/errors.ts';
import { logEvent } from '#src/log.ts';
import type { PotSync } from '#src/pot-sync/pot-sync.ts';
import type { PotSyncResult } from '#src/pot-sync/types.ts';
import type { ImportedTransaction } from '#src/repository/shared.ts';

const movesIn = ({ made }: PotSyncResult) => made.map(({ potId, amount, status, error }) => ({ pot: potId, amount, status, error }));

interface RepayFromPotInput {
  pots: PotSync;
  accountId: string;
  importedTransaction: ImportedTransaction;
}

export async function repayFromPot({ pots, accountId, importedTransaction: { importId, potId = null } }: RepayFromPotInput): Promise<void> {
  const about = { account: accountId, transaction: importId };
  try {
    const result = await pots.repay({ accountId, importId, potId });
    if (!result) {
      return;
    }
    const outcome = result.busy === true ? 'Didn’t repay a payment: another pot sync was still going' : 'Repaid a payment from its pot';
    logEvent({ area: 'pots', message: outcome, details: { ...about, moves: movesIn(result) } });
  } catch (error) {
    logEvent({ area: 'pots', message: 'Couldn’t repay a payment from its pot', details: { ...about, error: messageOf(error) } });
  }
}
