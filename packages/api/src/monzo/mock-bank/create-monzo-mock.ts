import { Hono } from 'hono';
import { createControlRoutes } from './control-routes.ts';
import { MockMonzo } from './mock-monzo.ts';
import { MockSignIn } from './mock-sign-in.ts';
import { createMonzoRoutes } from './monzo-routes.ts';
import { requireAccess, signInRoutes } from './sign-in-routes.ts';

export function createMonzoMock({ today = () => new Date() }: { today?: (() => Date) | undefined } = {}) {
  const monzo = new MockMonzo(today);
  const signIn = new MockSignIn((prefix) => monzo.takeNextId(prefix));
  return new Hono()
    .route('/', signInRoutes(signIn))
    .route('/', createControlRoutes(monzo, signIn))
    .use('*', requireAccess(signIn))
    .route('/', createMonzoRoutes(monzo));
}
