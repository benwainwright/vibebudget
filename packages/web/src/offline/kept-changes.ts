import { hasText, keptChangesSchema, type KeptChange } from '@budget/core';
import { getSignedInPerson } from '#src/lib/signed-in-person.ts';

const NONE: readonly KeptChange[] = [];

const getKeyNow = () => `budget.kept.${getSignedInPerson()}`;

const listeners = new Set<() => void>();
const lastRead = { saved: '', changes: NONE };

const listParsed = (saved: string): readonly KeptChange[] => {
  try {
    return keptChangesSchema.parse(JSON.parse(saved));
  } catch {
    return NONE;
  }
};

function listAll(): readonly KeptChange[] {
  const saved = localStorage.getItem(getKeyNow()) ?? '';
  if (saved !== lastRead.saved) {
    lastRead.saved = saved;
    lastRead.changes = hasText(saved) ? listParsed(saved) : NONE;
  }
  return lastRead.changes;
}

function save(changes: readonly KeptChange[]) {
  if (changes.length === 0) {
    localStorage.removeItem(getKeyNow());
  } else {
    localStorage.setItem(getKeyNow(), JSON.stringify(changes));
  }
  for (const handleChange of listeners) {
    handleChange();
  }
}

export const isWaiting = (change: KeptChange) => change.trouble === undefined;

export const keptChanges = {
  all: listAll,
  waiting: () => listAll().filter((change) => isWaiting(change)),
  add: (changes: readonly KeptChange[]) => {
    save([...listAll(), ...changes]);
  },
  change: (id: string, changes: Partial<KeptChange>) => {
    save(listAll().map((kept) => (kept.id === id ? { ...kept, ...changes } : kept)));
  },
  rename: (temporary: string | undefined, real: unknown) => {
    if (typeof real !== 'string' || !hasText(temporary)) {
      return;
    }
    const saved = JSON.stringify(listAll());
    save(listParsed(saved.replaceAll(temporary, () => real)));
  },
  remove: (ids: readonly string[]) => {
    save(listAll().filter((kept) => !ids.includes(kept.id)));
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
