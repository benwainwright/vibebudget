import type { ClientResponse, parseResponse } from 'hono/client';
import { ApiError } from './api-error.ts';

type Success<T extends ClientResponse<unknown>> = Awaited<ReturnType<typeof parseResponse<T>>>;

interface Problem {
  readonly error?: unknown;
  readonly code?: unknown;
}

const textOr = <Fallback>(value: unknown, fallback: Fallback) => (typeof value === 'string' ? value : fallback);

async function bodyOf(response: ClientResponse<unknown>): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

export async function unwrap<T extends ClientResponse<unknown>>(request: Promise<T>): Promise<Success<T>> {
  const response = await request;
  const body = await bodyOf(response);
  if (response.ok) {
    return body as Success<T>;
  }
  const { error, code } = body as Problem;
  const message = textOr(error, 'That didn’t work. Please check what you entered and try again.');
  throw new ApiError({ status: response.status, message, code: textOr(code, undefined) });
}
