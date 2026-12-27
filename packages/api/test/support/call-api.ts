import { definedOnly } from '@budget/core';
import type { createApp } from '#src/app.ts';
import { HttpStatus } from '#src/http-status.ts';
import type { BodyOf, Method } from './response-types.ts';

export interface Answer<Body> {
  status: number;
  body: Body;
}

export interface ApiCaller {
  <M extends Method, const Path extends string>(
    method: M,
    path: Path,
    body?: unknown,
  ): Promise<Answer<BodyOf<M, Path>>>;
  body<M extends Method, const Path extends string>(
    method: M,
    path: Path,
    body?: unknown,
  ): Promise<BodyOf<M, Path>>;
  status(method: Method, path: string, body?: unknown): Promise<number>;
  error(method: Method, path: string, body?: unknown): Promise<string>;
}

type App = Pick<ReturnType<typeof createApp>, 'request'>;

interface RequestInput {
  method: Method;
  token: string;
  body: unknown;
}

const requestFor = ({ method, token, body }: RequestInput): RequestInit => ({
  method,
  headers: {
    authorization: `Bearer ${token}`,
    ...(body !== undefined && { 'content-type': 'application/json' }),
  },
  ...definedOnly({ body: body === undefined ? undefined : JSON.stringify(body) }),
});

export function errorIn({ body }: Answer<unknown>): string {
  const { error } = body as { error?: string | { message: string } };
  if (error === undefined) {
    throw new Error('The request was not refused');
  }
  return typeof error === 'string' ? error : error.message;
}

export function apiCaller(app: App, token: string): ApiCaller {
  async function call<M extends Method, const Path extends string>(
    ...[method, path, body]: [method: M, path: Path, body?: unknown]
  ): Promise<Answer<BodyOf<M, Path>>> {
    const response = await app.request(`/api${path}`, requestFor({ method, token, body }));
    return { status: response.status, body: (await response.json()) as BodyOf<M, Path> };
  }

  return Object.assign(call, {
    async body<M extends Method, const Path extends string>(
      ...request: [method: M, path: Path, body?: unknown]
    ) {
      const { status, body } = await call(...request);
      if (status >= HttpStatus.BadRequest) {
        throw new Error(
          `${request[0]} ${request[1]} answered ${String(status)}: ${JSON.stringify(body)}`,
        );
      }
      return body;
    },
    async status(...request: [method: Method, path: string, body?: unknown]) {
      const { status } = await call(...request);
      return status;
    },
    async error(...request: [method: Method, path: string, body?: unknown]) {
      return errorIn(await call(...request));
    },
  });
}
