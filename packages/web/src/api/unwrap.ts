import { propertyOf } from '@budget/core';
import { type ClientResponse, parseResponse } from 'hono/client';
import { ApiError } from './api-error.ts';

const textOr = <Fallback>(value: unknown, fallback: Fallback) => (typeof value === 'string' ? value : fallback);

async function bodyOf(response: ClientResponse<unknown>): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

export async function unwrap<T extends ClientResponse<unknown>>(request: Promise<T>): ReturnType<typeof parseResponse<T>> {
  const response = await request;
  if (response.ok) {
    return parseResponse(response);
  }
  const problem = await bodyOf(response);
  const message = textOr(propertyOf(problem, 'error'), 'That didn’t work. Please check what you entered and try again.');
  throw new ApiError({ status: response.status, message, code: textOr(propertyOf(problem, 'code'), undefined) });
}
