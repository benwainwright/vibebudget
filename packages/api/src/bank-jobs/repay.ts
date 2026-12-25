import { messageOf } from '../errors.ts';
import { logEvent } from '../log.ts';
import type { PotSync, PotSyncResult } from '../pot-sync/index.ts';
import type { ImportedTransaction } from '../repository/index.ts';

const movesIn = ({ made }: PotSyncResult) => made.map(({ potId, amount, status, error }) => ({ pot: potId, amount, status, error }));

/**
 * Pays a payment back from its category's pot straight away. Failing doesn't
 * undo recording the payment: it's tried again when the payment settles, and
 * the daily sync brings every pot into line.
 */
export async function repayFromPot(pots: PotSync, accountId: string, { importId, potId = null }: ImportedTransaction): Promise<void> {
  const about = { account: accountId, transaction: importId };
  try {
    const result = await pots.repay({ accountId, importId, potId });
    if (!result) return;
    const outcome = result.busy ? 'Didn’t repay a payment: another pot sync was still going' : 'Repaid a payment from its pot';
    logEvent('pots', outcome, { ...about, moves: movesIn(result) });
  } catch (error) {
    logEvent('pots', 'Couldn’t repay a payment from its pot', { ...about, error: messageOf(error) });
  }
}
