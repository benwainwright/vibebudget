import { onlineManager, type QueryClient } from '@tanstack/react-query';
import { counted } from '#src/lib/counted.ts';
import { notifySuccess } from '#src/notify/notify.ts';
import { schedulePotSync } from '#src/pot-sync/schedule-pot-sync.ts';
import { canReachServer } from './can-reach-server.ts';
import { keptChanges } from './kept-changes.ts';
import { sendKept } from './send-kept.ts';

function afterSending(queryClient: QueryClient, sent: number) {
  if (sent === 0) {
    return;
  }
  notifySuccess(`Saved ${counted(sent, 'change')} made while you were offline`);
  if (keptChanges.all().length === 0) {
    schedulePotSync(queryClient);
  }
}

export async function didReconnect(queryClient: QueryClient): Promise<boolean> {
  if (!(await canReachServer())) {
    return false;
  }
  const wasWaiting = keptChanges.waiting().length > 0;
  const { sent, isDone } = await sendKept();
  if (!isDone) {
    return false;
  }
  if (wasWaiting) {
    void queryClient.invalidateQueries({ refetchType: 'none' });
  }
  onlineManager.setOnline(true);
  afterSending(queryClient, sent);
  return true;
}
