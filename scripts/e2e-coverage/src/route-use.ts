import { TrieRouter } from 'hono/router/trie-router';
import type { ApiRequest } from './api-request.ts';

export interface Route {
  method: string;
  path: string;
}

export interface RouteUse {
  byBrowser: string[];
  byOthers: string[];
  never: string[];
}

export const nameRoute = ({ method, path }: Route): string => `${method} ${path}`;

function routeFinder(routes: Route[]) {
  const router = new TrieRouter<string>();
  for (const route of routes) {
    router.add(route.method, route.path, nameRoute(route));
  }
  return ({ method, path }: ApiRequest): string | undefined =>
    router.match(method, path)[0][0]?.[0];
}

export function sortByUse(routes: Route[], requests: ApiRequest[]): RouteUse {
  const find = routeFinder(routes);
  const called = new Set(requests.map((request) => find(request)));
  const calledByBrowser = new Set(
    requests.filter(({ isFromBrowser }) => isFromBrowser).map((request) => find(request)),
  );
  const names = routes.map((route) => nameRoute(route));
  return {
    byBrowser: names.filter((name) => calledByBrowser.has(name)),
    byOthers: names.filter((name) => called.has(name) && !calledByBrowser.has(name)),
    never: names.filter((name) => !called.has(name)),
  };
}
