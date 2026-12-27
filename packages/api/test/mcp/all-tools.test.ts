import { describe, expect, it } from 'vitest';
import { ALL_TOOLS } from '#src/mcp/tools/all-tools.ts';
import { apiRoutes } from '#test/support/api-routes.ts';

const LEFT_OUT = new Map([
  ['ALL /api/mcp', 'This is the MCP server'],
  ['GET /api/health', 'Only for watching that the API is up'],
  ['POST /api/auth/login', 'Takes a password'],
  ['GET /.well-known/oauth-protected-resource', 'Only for connecting an AI client'],
  ['GET /.well-known/oauth-protected-resource/api/mcp', 'Only for connecting an AI client'],
  ['GET /.well-known/oauth-authorization-server', 'Only for connecting an AI client'],
  ['POST /api/oauth/register', 'Only for connecting an AI client'],
  ['POST /api/oauth/token', 'Only for connecting an AI client'],
  ['GET /api/oauth/request', 'Access is managed from the app'],
  ['POST /api/oauth/answer', 'Access is managed from the app'],
  ['GET /api/me', 'Accounts are managed from the app'],
  ['PATCH /api/me', 'Accounts are managed from the app'],
  ['POST /api/me/password', 'Takes a password'],
  ['PUT /api/me/monzo-client', 'Takes a secret'],
  ['GET /api/users', 'Accounts are managed from the app'],
  ['POST /api/users', 'Takes a password'],
  ['POST /api/users/:id/password', 'Takes a password'],
  ['DELETE /api/users/:id', 'Accounts are managed from the app'],
  ['GET /api/access-tokens', 'Access is managed from the app'],
  ['POST /api/access-tokens', 'Gives out a secret'],
  ['DELETE /api/access-tokens/:id', 'Access is managed from the app'],
  ['GET /api/push/key', 'Only for a browser’s own notifications'],
  ['POST /api/push/subscriptions', 'Only for a browser’s own notifications'],
  ['DELETE /api/push/subscriptions', 'Only for a browser’s own notifications'],
  ['GET /api/notifications/counts', 'Only for the number on the app’s icon'],
  ['GET /api/export', 'A whole budget is too long for an answer'],
  ['POST /api/import', 'Replaces the whole budget with a file'],
  ['GET /api/cron/quick-sync', 'Only for the scheduler'],
  ['GET /api/cron/sync', 'Only for the scheduler'],
  ['GET /api/cron/midnight', 'Only for the scheduler'],
  ['POST /api/webhooks/monzo/:secret', 'Only for Monzo'],
]);

const routeNames = () => apiRoutes().map(({ method, path }) => `${method} ${path}`);

describe('the MCP tools', () => {
  it('cover every API route, other than those left out for a reason', () => {
    const covered = new Set(ALL_TOOLS.map(({ method, path }) => `${method} /api${path}`));
    expect(routeNames().filter((route) => !covered.has(route) && !LEFT_OUT.has(route))).toEqual([]);
  });

  it('name only routes the API has', () => {
    const routes = routeNames();
    const named = [
      ...ALL_TOOLS.map(({ method, path }) => `${method} /api${path}`),
      ...LEFT_OUT.keys(),
    ];
    expect(named.filter((route) => !routes.includes(route))).toEqual([]);
  });

  it('have names of their own that every client takes', () => {
    const names = ALL_TOOLS.map(({ name }) => name);
    expect(new Set(names).size).toBe(names.length);
    expect(names.filter((name) => !/^[a-z_]{1,64}$/.test(name))).toEqual([]);
  });
});
