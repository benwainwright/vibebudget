export const REVALIDATE_CACHE_CONTROL = 'private, no-cache';

const REVALIDATED = [
  /^\/api\/dashboard$/,
  /^\/api\/budget\/\d{4}-\d{2}$/,
  /^\/api\/budgets$/,
  /^\/api\/reports\/forecast$/,
  /^\/api\/scenarios\/base$/,
  /^\/api\/accounts$/,
  /^\/api\/settings\/dashboard$/,
  /^\/api\/notifications\/counts$/,
  /^\/api\/recurring\/suggestions$/,
  /^\/api\/recurring\/upcoming$/,
  /^\/api\/payees$/,
  /^\/api\/payees\/similar$/,
];

export const isRevalidated = (path: string): boolean =>
  REVALIDATED.some((pattern) => pattern.test(path));
