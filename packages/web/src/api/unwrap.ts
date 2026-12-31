import { readProperty } from '@budget/core';
import { type ClientResponse, parseResponse } from 'hono/client';
import { ApiError } from './api-error.ts';

type Answer = Pick<Response, 'status' | 'json'>;

const readTextOr = <Fallback>(value: unknown, fallback: Fallback) => (typeof value === 'string' ? value : fallback);

async function readBody(response: Answer): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

export async function readProblem(response: Answer): Promise<ApiError> {
  const problem = await readBody(response);
  const message = readTextOr(readProperty(problem, 'error'), 'That didn’t work. Please check what you entered and try again.');
  return new ApiError({ status: response.status, message, code: readTextOr(readProperty(problem, 'code'), undefined) });
}

export async function unwrap<Value extends ClientResponse<unknown>>(request: Promise<Value>): ReturnType<typeof parseResponse<Value>> {
  const response = await request;
  if (response.ok) {
    return parseResponse(response);
  }
  throw await readProblem(response);
}
