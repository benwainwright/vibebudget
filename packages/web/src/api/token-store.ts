const TOKEN_KEY = 'budget.token';

export const tokenStore = {
  get: (): string | null => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => {
    localStorage.setItem(TOKEN_KEY, token);
  },
  clear: () => {
    localStorage.removeItem(TOKEN_KEY);
  },
};

export const isTokenChange = ({ key }: StorageEvent) => key === TOKEN_KEY || key === null;

const KEPT = /^budget\.(cache$|last)/;

export function forgetEverything() {
  tokenStore.clear();
  for (const key of Object.keys(localStorage)) {
    if (KEPT.test(key)) {
      localStorage.removeItem(key);
    }
  }
}

export const SIGNED_OUT_EVENT = 'budget:signed-out';
