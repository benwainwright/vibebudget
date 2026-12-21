/**
 * The home page's data, which the browser keeps for five minutes and then,
 * for up to an hour more, shows while it fetches a fresh copy. `private`
 * keeps it out of shared caches such as Vercel's, as it needs a session.
 */
export const BROWSER_CACHE_CONTROL = 'private, max-age=300, stale-while-revalidate=3600';

/** The GET endpoints, under /api, whose responses the browser may keep. */
const BROWSER_CACHED = [
  /^\/api\/dashboard$/,
  /^\/api\/budget\/\d{4}-\d{2}$/,
  /^\/api\/reports\/forecast$/,
  /^\/api\/accounts$/,
  /^\/api\/settings\/dashboard$/,
  /^\/api\/recurring\/suggestions$/,
  /^\/api\/pots\/all$/,
];

export const isBrowserCached = (path: string): boolean => BROWSER_CACHED.some((pattern) => pattern.test(path));

/**
 * The query parameter the app adds to these requests, holding its build's id
 * and a number that goes up with every change it makes. A change, or a new
 * version of the app, gets a new address, so the browser's kept copy from
 * before it isn't used.
 */
export const CACHE_VERSION_PARAM = '_v';
