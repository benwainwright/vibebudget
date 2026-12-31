import { pickDefined } from '@budget/core';
import type { createApp } from '#src/app.ts';
import { HttpStatus } from '#src/http-status.ts';
import type { BodyOf, Method } from './response-types.ts';

export interface Answer<Body> {
  status: number;
  body: Body;
}

export interface ApiCaller {
  <TypeM extends Method, const Path extends string>(method: TypeM, path: Path, body?: unknown): Promise<Answer<BodyOf<TypeM, Path>>>;
  body<TypeM extends Method, const Path extends string>(method: TypeM, path: Path, body?: unknown): Promise<BodyOf<TypeM, Path>>;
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
  headers: { authorization: `Bearer ${token}`, ...(body !== undefined && { 'content-type': 'application/json' }) },
  ...pickDefined({ body: body === undefined ? undefined : JSON.stringify(body) }),
});

export function errorIn({ body }: Answer<unknown>): string {
  const { error } = body as { error?: string | { message: string } };
  if (error === undefined) {
    throw new Error('The request was not refused');
  }
  return typeof error === 'string' ? error : error.message;
}

export function apiCaller(app: App, token: string): ApiCaller {
  async function call<TypeM extends Method, const Path extends string>(
    ...[method, path, body]: [method: TypeM, path: Path, body?: unknown]
  ): Promise<Answer<BodyOf<TypeM, Path>>> {
    const response = await app.request(`/api${path}`, requestFor({ method, token, body }));
    return { status: response.status, body: (await response.json()) as BodyOf<TypeM, Path> };
  }

  return Object.assign(call, {
    async body<TypeM extends Method, const Path extends string>(...request: [method: TypeM, path: Path, body?: unknown]) {
      const { status, body } = await call(...request);
      if (status >= HttpStatus.BadRequest) {
        throw new Error(`${request[0]} ${request[1]} answered ${String(status)}: ${JSON.stringify(body)}`);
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
