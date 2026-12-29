import { createHash } from 'node:crypto';
import { REVALIDATE_CACHE_CONTROL } from '@budget/core';
import type { Context, MiddlewareHandler } from 'hono';
import { matchedRoutes } from 'hono/route';
import { HttpStatus } from '#src/http-status.ts';

type Generator = (request: Request) => unknown;
const generators = new WeakMap<object, Generator>();
const fromResponse = Symbol('response');

const passThrough: MiddlewareHandler = async (_context, next) => next();

export function etag(generate: Generator): MiddlewareHandler {
  const declaration = passThrough.bind(undefined);
  generators.set(declaration, generate);
  return declaration;
}

export const noEtag: MiddlewareHandler = async (context, next) => {
  context.header('cache-control', 'no-store');
  await next();
};

export const responseEtag = etag(() => fromResponse);

function tagFor({ build, owner, url }: { build: string; owner: string; url: string }, data: unknown) {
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

function headersFor(etag: string) {
  return { etag, 'cache-control': REVALIDATE_CACHE_CONTROL, vary: 'authorization' };
}

function generatorFor(context: Context) {
  const route = matchedRoutes(context).filter(({ method }) => method === 'GET');
  if (context.req.method !== 'GET' || route.length === 0 || route.some(({ handler }) => handler === noEtag)) {
    return;
  }
  const generate = route.map(({ handler }) => generators.get(handler)).find((entry) => entry !== undefined);
  if (!generate) {
    throw new Error(`Missing ETag generator for GET ${context.req.path}`);
  }
  return generate;
}

export function requireEtag(build = String(Date.now()), owner = ''): MiddlewareHandler {
  return async (context, next) => {
    const generate = generatorFor(context);
    if (!generate) {
      return next();
    }
    const scope = { build, owner, url: context.req.url };
    const data = await generate(context.req.raw);
    const early = data === fromResponse ? undefined : tagFor(scope, data);
    if (early !== undefined && hasMatchingTag(context, early)) {
      return context.body(null, HttpStatus.NotModified, headersFor(early));
    }
    await next();
    if (context.res.status !== HttpStatus.Ok) {
      return;
    }
    const tag = early ?? tagFor(scope, await context.res.clone().text());
    if (early === undefined && hasMatchingTag(context, tag)) {
      Object.assign(context, { res: new Response(null, { status: HttpStatus.NotModified, headers: headersFor(tag) }) });
      return;
    }
    const headers = Object.entries(headersFor(tag));
    for (const [name, value] of headers) {
      context.res.headers.set(name, value);
    }
  };
}
