import { hasText, type KeptChange } from '@budget/core';
import { keptChanges } from './kept-changes.ts';
import { NotSentError, type UnsentChange } from './not-sent-error.ts';

export type KeptNote = Pick<KeptChange, 'label'> & Partial<Pick<KeptChange, 'was' | 'makes'>>;

const listNoted = ({ id, method, path, body }: UnsentChange, note: KeptNote): KeptChange[] =>
  hasText(id) ? [{ id, method, path, body, ...note, at: Date.now(), tries: 0 }] : [];

const keptErrors = new WeakSet<Error>();

export const isKeptForLater = (error: Error | null) => error !== null && keptErrors.has(error);

export function wasKeptForLater(error: unknown, note: KeptNote | undefined): boolean {
  if (!note || !(error instanceof NotSentError)) {
    return false;
  }
  const changes = error.changes.flatMap((change) => listNoted(change, note));
  if (changes.length < error.changes.length) {
    return false;
  }
  try {
    keptChanges.add(changes);
    keptErrors.add(error);
    return true;
  } catch {
    return false;
  }
}
