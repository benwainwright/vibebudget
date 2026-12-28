import type { Page } from '@playwright/test';

const DATABASE = 'budget';
const STORE = 'pages';
const SAVED_PAGES = { from: 'cache.', until: 'cache/' };

export async function forgetSavedPagesOnEachLoad(page: Page) {
  await page.addInitScript(
    ({ database, storeName, saved }) => {
      if (origin === 'null') {
        return;
      }
      const opening = indexedDB.open(database);
      opening.addEventListener('upgradeneeded', () => {
        opening.result.createObjectStore(storeName);
      });
      opening.addEventListener('success', () => {
        opening.result.transaction(storeName, 'readwrite').objectStore(storeName).delete(IDBKeyRange.bound(saved.from, saved.until));
      });
    },
    { database: DATABASE, storeName: STORE, saved: SAVED_PAGES },
  );
}
