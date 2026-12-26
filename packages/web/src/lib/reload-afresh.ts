import { keptPages } from '#src/offline/kept-pages.ts';

export async function reloadAfresh() {
  await keptPages.forget();
  location.reload();
}
