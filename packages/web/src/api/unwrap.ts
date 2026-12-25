import type { ClientResponse, parseResponse } from 'hono/client';
import { ApiError } from './api-error.ts';

type Success<T extends ClientResponse<unknown>> = Awaited<ReturnType<typeof parseResponse<T>>>;

export async function unwrap<T extends ClientResponse<unknown>>(request: Promise<T>): Promise<Success<T>> {
  const response = await request;
  const body = (await response.json().catch(() => ({}))) as { error?: unknown; code?: unknown };
  if (!response.ok) {
    const message = typeof body.error === 'string' ? body.error : 'That didn’t work. Please check what you entered and try again.';
    throw new ApiError(response.status, message, typeof body.code === 'string' ? body.code : undefined);
  }
  return body as Success<T>;
}
