import { describeOverspent, hasText } from '@budget/core';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { notifyError, notifyInfo, notifySuccess } from '#src/notify/notify.ts';
import type { QueryClient } from '@tanstack/react-query';
import { queries } from '#src/queries/queries.ts';

type PotSyncResult = Awaited<ReturnType<typeof syncPotsRequest>>;

const syncPotsRequest = () => unwrap(client.pots.sync.$post());

function whyHeld({ live, plan }: PotSyncResult): string | null {
  const overspent = plan?.overspent ?? [];
  return live && overspent.length > 0
    ? `Pot moves are waiting: ${describeOverspent(overspent)}. They carry on once that’s covered.`
    : null;
}

function reportMoves({ made: moves, plan }: PotSyncResult) {
  const failed = moves.find((made) => made.status === 'failed');
  const done = moves.filter((made) => made.status === 'done').length;
  if (failed) {
    const name = plan?.pots.find((pot) => pot.potId === failed.potId)?.name ?? 'a pot';
    notifyError(new Error(`Couldn’t move money for ${name}: ${String(failed.error)}`));
  } else if (done > 0) {
    notifySuccess(`Moved money between ${String(done)} pot${done === 1 ? '' : 's'}`);
  }
}

export function reportPotSync(result: PotSyncResult | { error: string }) {
  if ('error' in result) {
    notifyError(new Error(`Couldn’t sync pots: ${result.error}`));
    return;
  }
  if (result.busy === true) {
    notifyInfo('Another pot sync is still moving money. Try again in a minute.');
    return;
  }
  const held = whyHeld(result);
  if (hasText(held)) {
    notifyInfo(held);
    return;
  }
  reportMoves(result);
}

export async function syncPots(queryClient: QueryClient) {
  try {
    const result = await syncPotsRequest();
    reportPotSync(result);
    return result;
  } catch (error) {
    notifyError(error);
    return null;
  } finally {
    await Promise.all(
      [queries.pots().queryKey, ['history']].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
  }
}
