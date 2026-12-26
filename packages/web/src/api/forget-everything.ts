import { keptPages } from '#src/offline/kept-pages.ts';
import { tokenStore } from './token-store.ts';

const LAST_SEEN = /^budget\.last/;

export function forgetEverything() {
  tokenStore.clear();
  void keptPages.forget();
  for (const key of Object.keys(localStorage)) {
    if (LAST_SEEN.test(key)) {
      localStorage.removeItem(key);
    }
  }
}
