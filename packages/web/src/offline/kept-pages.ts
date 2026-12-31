import { clear, createStore, get, set, type UseStore } from 'idb-keyval';
import { tokenStore } from '#src/api/token-store.ts';
import { runQuietly } from '#src/lib/quietly.ts';
import { getSignedInPerson } from '#src/lib/signed-in-person.ts';

const LONGEST_WAIT_MS = 1000;

const opened: { store?: UseStore } = {};

const openStore = () => (opened.store ??= createStore('budget', 'pages'));

const runInStore = async <Result>(work: (pages: UseStore) => Promise<Result>): Promise<Result> => work(openStore());

const waitAtMost = async (delay: number) => {
  await new Promise((resolve) => {
    setTimeout(resolve, delay);
  });
  return null;
};

export const keptPages = {
  getItem: async (key: string): Promise<string | null> => {
    const read = runQuietly(runInStore((pages) => get<string>(`${key}.${getSignedInPerson()}`, pages)));
    return (await Promise.race([read, waitAtMost(LONGEST_WAIT_MS)])) ?? null;
  },
  setItem: async (key: string, saved: string): Promise<void> => {
    if (tokenStore.get() !== null) {
      await runQuietly(runInStore((pages) => set(`${key}.${getSignedInPerson()}`, saved, pages)));
    }
  },
  removeItem: () => keptPages.forget(),
  forget: async (): Promise<void> => {
    await runQuietly(runInStore((pages) => clear(pages)));
  },
};
