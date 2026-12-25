/** Somewhere outside the database to keep what the watch last saw, which every copy of the app can read. It may be lost at any time. */
export interface WatchStore {
  get(): Promise<string | null>;
  set(value: string): Promise<void>;
}

/** Keeps it in this process, for development, where there's only one. */
export function memoryStore(): WatchStore {
  let kept: string | null = null;
  return {
    get: () => Promise.resolve(kept),
    set: (value) => {
      kept = value;
      return Promise.resolve();
    },
  };
}
