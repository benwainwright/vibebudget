import { readProperty } from '@budget/core';

const LONGEST_WAIT_MS = 8000;

export async function canReachServer(): Promise<boolean> {
  try {
    const response = await fetch(new URL('/api/health', location.origin), {
      cache: 'no-store',
      signal: AbortSignal.timeout(LONGEST_WAIT_MS),
    });
    const answer: unknown = await response.json();
    return response.ok && readProperty(answer, 'ok') === true;
  } catch {
    return false;
  }
}
