/**
 * How the browser may keep the data of the home page and others that are read often: it keeps a copy but must
 * ask the server each time whether it's still current (`no-cache`), and the
 * server answers "not modified" without reading the data when nothing has
 * changed. `private` keeps it out of shared caches such as Vercel's, as it
 * needs a session.
 */
export const REVALIDATE_CACHE_CONTROL = 'private, no-cache';

/**
 * The GET endpoints, under /api, answered this way. Each depends only on the
 * database and the day, which is what a response's ETag says. Pots aren't
 * here, as they come from the bank.
 */
const REVALIDATED = [
  /^\/api\/dashboard$/,
  /^\/api\/budget\/\d{4}-\d{2}$/,
  /^\/api\/reports\/forecast$/,
  /^\/api\/scenarios\/base$/,
  /^\/api\/accounts$/,
  /^\/api\/settings\/dashboard$/,
  /^\/api\/recurring\/suggestions$/,
  /^\/api\/recurring\/upcoming$/,
  /^\/api\/payees$/,
  /^\/api\/payees\/similar$/,
];

export const isRevalidated = (path: string): boolean => REVALIDATED.some((pattern) => pattern.test(path));
