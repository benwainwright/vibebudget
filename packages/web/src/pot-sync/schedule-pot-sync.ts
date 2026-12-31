import { type Minor, MS_PER_SECOND } from '@budget/core';
import { buildPausable, type Pausable } from '#src/lib/pausable.ts';
import { runQuietly } from '#src/lib/quietly.ts';
import { onlineManager, type QueryClient } from '@tanstack/react-query';
import { notices, notifySuccess } from '#src/notify/notify.ts';
import { formatMoneyAmount } from '#src/lib/format.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { IMPORTED_DATA } from '#src/queries/imported-data.ts';
import { queries } from '#src/queries/queries.ts';
import { syncPots } from './sync-pots.ts';
import { createElement } from 'react';
import { PotSyncNotice } from '#src/components/domain/monzo/PotSyncNotice.tsx';

export const POT_SYNC_DELAY_MS = 10_000;

export const POT_CONFIRM_MS = 15_000;

export const POT_NOTICE_ID = 'pot-sync';

interface PotTransfer {
  readonly name: string;
  readonly amount: Minor;
}

const potTimers = new WeakMap<QueryClient, Pausable>();

export function stopWaitingPotSync(queryClient: QueryClient) {
  potTimers.get(queryClient)?.stop();
  potTimers.delete(queryClient);
  notices.hide(POT_NOTICE_ID);
}

export function requestPotSync(queryClient: QueryClient) {
  stopWaitingPotSync(queryClient);
  potTimers.set(
    queryClient,
    buildPausable(() => void syncPotsIfOn(queryClient), POT_SYNC_DELAY_MS),
  );
}

export const describeMoves = (transfers: readonly PotTransfer[]) =>
  transfers
    .map((move) =>
      move.amount > 0 ? `${formatMoneyAmount(move.amount)} into ${move.name}` : `${formatMoneyAmount(-move.amount)} out of ${move.name}`,
    )
    .join(', ');

async function listPlannedMoves(queryClient: QueryClient): Promise<PotTransfer[]> {
  const paid = await runQuietly(unwrap(client.pots.payments.$post()));
  if (paid && paid.imported > 0) {
    await Promise.all(IMPORTED_DATA.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  }
  const status = await runQuietly(queryClient.query({ ...queries.pots(), staleTime: 0 }));
  return status?.settings.enabled === true ? (status.plan?.transfers ?? []) : [];
}

function askBeforeMoving(queryClient: QueryClient, moves: PotTransfer[]) {
  let isSettled = false;
  const settle = (then: () => void) => () => {
    if (isSettled) {
      return;
    }
    isSettled = true;
    stopWaitingPotSync(queryClient);
    then();
  };
  const move = settle(() => void syncPots(queryClient));
  const cancel = settle(() => {
    notifySuccess('Pots left as they are. Use “Sync pots now” in the Monzo pots settings when you’re ready.');
  });
  const timer = buildPausable(move, POT_CONFIRM_MS);
  notices.show({
    key: POT_NOTICE_ID,
    title: `Moving money between pots in ${String(POT_CONFIRM_MS / MS_PER_SECOND)} seconds`,
    description: createElement(PotSyncNotice, { timer, moves: describeMoves(moves), onMove: move, onCancel: cancel }),
  });
  potTimers.set(queryClient, timer);
}

async function syncPotsIfOn(queryClient: QueryClient) {
  if (queryClient.isMutating() > 0 || !onlineManager.isOnline()) {
    requestPotSync(queryClient);
    return;
  }
  const asked = potTimers.get(queryClient);
  const moves = await listPlannedMoves(queryClient);
  const isStillAsked = potTimers.get(queryClient) === asked;
  if (isStillAsked && moves.length > 0) {
    askBeforeMoving(queryClient, moves);
  }
}
