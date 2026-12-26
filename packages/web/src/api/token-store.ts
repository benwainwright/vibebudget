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

export const SIGNED_OUT_EVENT = 'budget:signed-out';
