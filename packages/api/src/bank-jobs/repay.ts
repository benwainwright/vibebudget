import { messageOf } from '../errors.ts';
import { logEvent } from '../log.ts';
import type { PotSync, PotSyncResult } from '../pot-sync/index.ts';
import type { ImportedTransaction } from '../repository/index.ts';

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
    if (!result) return;
    const outcome = result.busy ? 'Didn’t repay a payment: another pot sync was still going' : 'Repaid a payment from its pot';
    logEvent({ area: 'pots', message: outcome, details: { ...about, moves: movesIn(result) } });
  } catch (error) {
    logEvent({ area: 'pots', message: 'Couldn’t repay a payment from its pot', details: { ...about, error: messageOf(error) } });
  }
}
