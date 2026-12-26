import { hasText, keptChangesSchema, type KeptChange } from '@budget/core';
import { signedInPerson } from '#src/lib/signed-in-person.ts';

const NONE: readonly KeptChange[] = [];

const keyNow = () => `budget.kept.${signedInPerson()}`;

const listeners = new Set<() => void>();
const lastRead = { saved: '', changes: NONE };

const parsed = (saved: string): readonly KeptChange[] => {
  try {
    return keptChangesSchema.parse(JSON.parse(saved));
  } catch {
    return NONE;
  }
};

function all(): readonly KeptChange[] {
  const saved = localStorage.getItem(keyNow()) ?? '';
  if (saved !== lastRead.saved) {
    lastRead.saved = saved;
    lastRead.changes = hasText(saved) ? parsed(saved) : NONE;
  }
  return lastRead.changes;
}

function save(changes: readonly KeptChange[]) {
  if (changes.length === 0) {
    localStorage.removeItem(keyNow());
  } else {
    localStorage.setItem(keyNow(), JSON.stringify(changes));
  }
  for (const listener of listeners) {
    listener();
  }
}

export const isWaiting = (change: KeptChange) => change.trouble === undefined;

export const keptChanges = {
  all,
  waiting: () => all().filter((change) => isWaiting(change)),
  add: (changes: readonly KeptChange[]) => {
    save([...all(), ...changes]);
  },
  change: (id: string, changes: Partial<KeptChange>) => {
    save(all().map((kept) => (kept.id === id ? { ...kept, ...changes } : kept)));
  },
  rename: (temporary: string | undefined, real: unknown) => {
    if (typeof real !== 'string' || !hasText(temporary)) {
      return;
    }
    const saved = JSON.stringify(all());
    save(parsed(saved.replaceAll(temporary, () => real)));
  },
  remove: (ids: readonly string[]) => {
    save(all().filter((kept) => !ids.includes(kept.id)));
  },
  forget: () => {
    save(NONE);
  },
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    addEventListener('storage', listener);
    return () => {
      listeners.delete(listener);
      removeEventListener('storage', listener);
    };
  },
};
