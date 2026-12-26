import type { KeptChange } from '@budget/core';
import { onlineManager } from '@tanstack/react-query';
import { tokenStore } from '#src/api/token-store.ts';

const claims = (sub: string) => btoa(JSON.stringify({ sub }));

export const signInAs = (person: string) => {
  tokenStore.set(`x.${claims(person)}.y`);
};

export const goOffline = () => {
  onlineManager.setOnline(false);
};

export const kept = (overrides: Partial<KeptChange> = {}): KeptChange => ({
  id: 'k1',
  method: 'PUT',
  path: '/api/budget/2026-12/categories/food',
  body: { amount: 5000 },
  label: 'Assign £50.00 to Groceries',
  at: Date.now(),
  tries: 0,
  ...overrides,
});
