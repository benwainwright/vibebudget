import { createHash } from 'node:crypto';
import { REVALIDATE_CACHE_CONTROL } from '@budget/core';
import type { Context, MiddlewareHandler } from 'hono';
import { matchedRoutes } from 'hono/route';
import { HttpStatus } from '#src/http-status.ts';

type Generator = (context: Context) => unknown;
const generators = new WeakMap<object, Generator>();
const fromResponse = Symbol('response');

const passThrough: MiddlewareHandler = async (_context, next) => next();

const uncached = new WeakSet<object>();

export function declarePolicy<Route extends object>(declaration: Route, generate?: Generator): Route {
  if (!generate) {
    uncached.add(declaration);
    return declaration;
  }
  generators.set(declaration, generate);
  return declaration;
}

export function declareEtag(generate: Generator): MiddlewareHandler {
  return declarePolicy(passThrough.bind(undefined), generate);
}

export const declareNoEtag: MiddlewareHandler = declarePolicy(async (context, next) => {
  context.header('cache-control', 'no-store');
  await next();
});

export const declareResponseEtag = declareEtag(() => fromResponse);

function buildTag({ build, owner, url }: { build: string; owner: string; url: string }, data: unknown) {
  const digest = createHash('sha256')
    .update(JSON.stringify([owner, url, data]))
    .digest('base64url');
  return `W/"${build}.${digest}"`;
}

function hasMatchingTag(context: Context, tag: string) {
  return (
    context.req
      .header('if-none-match')
      ?.split(',')
      .some((item) => item.trim().replace(/^W\//, '') === tag.slice(2)) ?? false
  );
}

function buildHeaders(etag: string) {
  return { etag, 'cache-control': REVALIDATE_CACHE_CONTROL, vary: 'authorization' };
}

function findGenerator(context: Context) {
  const route = matchedRoutes(context).filter(({ method }) => method === 'GET');
  if (context.req.method !== 'GET' || route.length === 0 || route.some(({ handler }) => uncached.has(handler))) {
    return;
  }
  const [first, ...others] = route.filter(({ handler }) => generators.has(handler));
  const generate = first && generators.get(first.handler);
  if (!generate) {
    throw new Error(`Missing ETag generator for GET ${context.req.path}`);
  }
  if (others.some(({ path }) => path === first.path)) {
    throw new Error(`Multiple ETag generators for GET ${context.req.path}`);
  }
  return generate;
}

export function requireEtag(build = String(Date.now()), owner = ''): MiddlewareHandler {
  return async (context, next) => {
    const generate = findGenerator(context);
    if (!generate) {
      return next();
    }
    const scope = { build, owner, url: context.req.url };
    const data = await generate(context);
    const early = data === fromResponse ? undefined : buildTag(scope, data);
    if (early !== undefined && hasMatchingTag(context, early)) {
      return context.body(null, HttpStatus.NotModified, buildHeaders(early));
    }
    await next();
    if (context.res.status !== HttpStatus.Ok) {
      return;
    }
    const tag = early ?? buildTag(scope, await context.res.clone().text());
    if (early === undefined && hasMatchingTag(context, tag)) {
      Object.assign(context, { res: new Response(null, { status: HttpStatus.NotModified, headers: buildHeaders(tag) }) });
      return;
    }
    const headers = Object.entries(buildHeaders(tag));
    for (const [name, value] of headers) {
      context.res.headers.set(name, value);
    }
  };
}
