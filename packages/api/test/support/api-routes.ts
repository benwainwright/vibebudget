import { createApp } from '#src/app.ts';
import { createBudgetRoutesFor } from '#src/app/budget-routes.ts';
import { createWithData } from '#src/data/with-data.ts';
import type { Repository } from '#src/repository/repository.ts';
import type { AppContext, AppDependencies } from '#src/routes/context.ts';

interface Route {
  method: string;
  path: string;
}

const isSameRoute = (one: Route, other: Route) => one.method === other.method && one.path === other.path;

export function apiRoutes(): Route[] {
  const dependencies = {} as AppDependencies;
  const routes = [
    ...createApp(dependencies).routes,
    ...createBudgetRoutesFor({
      deps: dependencies,
      person: { id: 'test' },
      withData: createWithData({} as unknown as Repository),
    } as AppContext).routes,
  ];
  const own = routes.filter(({ method, path }) => method !== 'ALL' || !path.endsWith('*'));
  return own.filter((route, index) => own.findIndex((other) => isSameRoute(route, other)) === index);
}
