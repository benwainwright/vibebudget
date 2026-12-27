import { clear, createStore, get, set, type UseStore } from 'idb-keyval';
import { tokenStore } from '#src/api/token-store.ts';
import { quietly } from '#src/lib/quietly.ts';
import { signedInPerson } from '#src/lib/signed-in-person.ts';

const LONGEST_WAIT_MS = 1000;

const opened: { store?: UseStore } = {};

const store = () => (opened.store ??= createStore('budget', 'pages'));

const inStore = async <Result>(work: (pages: UseStore) => Promise<Result>): Promise<Result> =>
  work(store());

const waitAtMost = async (delay: number) => {
  await new Promise((resolve) => {
    setTimeout(resolve, delay);
  });
  return null;
};

export const keptPages = {
  getItem: async (key: string): Promise<string | null> => {
    const read = quietly(inStore((pages) => get<string>(`${key}.${signedInPerson()}`, pages)));
    return (await Promise.race([read, waitAtMost(LONGEST_WAIT_MS)])) ?? null;
  },
  setItem: async (key: string, saved: string): Promise<void> => {
    if (tokenStore.get() !== null) {
      await quietly(inStore((pages) => set(`${key}.${signedInPerson()}`, saved, pages)));
    }
  },
  removeItem: () => keptPages.forget(),
  forget: async (): Promise<void> => {
    await quietly(inStore((pages) => clear(pages)));
  },
};
