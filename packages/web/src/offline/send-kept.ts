import { propertyOf, type KeptChange } from '@budget/core';
import { keptChanges } from './kept-changes.ts';
import { sendOne, type Outcome } from './send-one.ts';
import { sending } from './sending.ts';

const MOST_TRIES = 3;
const LOCK = 'budget.kept';

interface Sent {
  readonly sent: number;
  readonly isDone: boolean;
}

function laterEditsTo(change: KeptChange): readonly KeptChange[] {
  const waiting = keptChanges.waiting();
  return waiting.filter(
    ({ id, method, path, was }) =>
      id !== change.id && was !== undefined && method === change.method && path === change.path,
  );
}

function flag(change: KeptChange, trouble: NonNullable<KeptChange['trouble']>) {
  const later = trouble.isClash ? laterEditsTo(change) : [];
  const last = later.at(-1) ?? change;
  const body = Object.fromEntries(
    [change, ...later].flatMap((edit) => Object.entries(edit.body ?? {})),
  );
  keptChanges.remove(later.map(({ id }) => id));
  keptChanges.change(change.id, { trouble, label: last.label, ...(change.body && { body }) });
}

function didSettle(change: KeptChange, outcome: Outcome): boolean {
  if (outcome.kind === 'sent') {
    keptChanges.remove([change.id]);
    keptChanges.rename(change.makes, propertyOf(outcome.answer, 'id'));
    return true;
  }
  if (outcome.kind === 'trouble') {
    flag(change, { message: outcome.message, isClash: outcome.isClash });
    return true;
  }
  const tries = change.tries + (outcome.isServerAtFault ? 1 : 0);
  keptChanges.change(change.id, { tries });
  if (tries < MOST_TRIES) {
    return false;
  }
  flag(change, { message: 'Budget couldn’t save this. Try it again in a while.', isClash: false });
  return true;
}

async function sendInOrder(): Promise<Sent> {
  let sent = 0;
  for (let [next] = keptChanges.waiting(); next; [next] = keptChanges.waiting()) {
    const outcome = await sendOne(next);
    if (!didSettle(next, outcome)) {
      return { sent, isDone: false };
    }
    sent += outcome.kind === 'sent' ? 1 : 0;
  }
  return { sent, isDone: true };
}

export async function sendKept(): Promise<Sent> {
  if (keptChanges.waiting().length === 0) {
    return { sent: 0, isDone: true };
  }
  sending.set(true);
  try {
    return await ('locks' in navigator
      ? navigator.locks.request(LOCK, sendInOrder)
      : sendInOrder());
  } finally {
    sending.set(false);
  }
}
