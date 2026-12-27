import type { Page } from '@playwright/test';

const LOADS_BETWEEN = 5;

async function collectGarbage(page: Page) {
  try {
    await page.requestGC();
  } catch (error) {
    if (!page.isClosed()) {
      throw error;
    }
  }
}

export function freeLoadedFiles(page: Page) {
  const state = { loads: 0 };
  page.on('load', () => {
    state.loads += 1;
    if (state.loads % LOADS_BETWEEN === 0) {
      void collectGarbage(page);
    }
  });
}
