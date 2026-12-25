export interface WatchStore {
  get(): Promise<string | null>;
  set(value: string): Promise<void>;
}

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
