import type { QueryClient } from '@tanstack/react-query';
import { notices, notifySuccess } from '../notify/notify.ts';
import { money } from '../lib/format.ts';
import { unwrap } from '../api/unwrap.ts';
import { client } from '../api/client.ts';
import { IMPORTED_DATA } from '../queries/imported-data.ts';
import { queries } from '../queries/queries.ts';
import { syncPots } from './sync-pots.ts';
import { createElement } from 'react';
import { PotSyncNotice } from '../components/PotSyncNotice/PotSyncNotice.tsx';

export const POT_SYNC_DELAY_MS = 10_000;

export const POT_CONFIRM_MS = 15_000;

export const POT_NOTICE_ID = 'pot-sync';

const potTimers = new WeakMap<QueryClient, ReturnType<typeof setTimeout>>();

export function stopWaitingPotSync(queryClient: QueryClient) {
  clearTimeout(potTimers.get(queryClient));
  notices.hide(POT_NOTICE_ID);
}

export function schedulePotSync(queryClient: QueryClient) {
  stopWaitingPotSync(queryClient);
  potTimers.set(
    queryClient,
    setTimeout(() => void syncPotsIfOn(queryClient), POT_SYNC_DELAY_MS),
  );
}

export const describeMoves = (transfers: { name: string; amount: number }[]) =>
  transfers
    .map((move) => (move.amount > 0 ? `${money(move.amount)} into ${move.name}` : `${money(-move.amount)} out of ${move.name}`))
    .join(', ');

async function syncPotsIfOn(queryClient: QueryClient) {
  if (queryClient.isMutating() > 0) {
    schedulePotSync(queryClient);
    return;
  }
  const paid = await unwrap(client.pots.payments.$post()).catch(() => null);
  if (paid && paid.imported > 0) await Promise.all(IMPORTED_DATA.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  const status = await queryClient.fetchQuery({ ...queries.pots(), staleTime: 0 }).catch(() => null);
  if (!status?.settings.enabled || !status.plan || status.plan.transfers.length === 0) return;
  let isSettled = false;
  const settle = (then: () => void) => () => {
    if (isSettled) return;
    isSettled = true;
    stopWaitingPotSync(queryClient);
    then();
  };
  const move = settle(() => void syncPots(queryClient));
  const cancel = settle(() => {
    notifySuccess('Pots left as they are. Use “Sync pots now” in the Monzo pots settings when you’re ready.');
  });
  notices.show({
    key: POT_NOTICE_ID,
    title: `Moving money between pots in ${String(POT_CONFIRM_MS / 1000)} seconds`,
    description: createElement(PotSyncNotice, { moves: describeMoves(status.plan.transfers), onMove: move, onCancel: cancel }),
  });
  potTimers.set(queryClient, setTimeout(move, POT_CONFIRM_MS));
}
