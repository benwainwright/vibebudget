import { hasText } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { SIGN_IN_ATTEMPTS, SIGN_IN_WINDOW_MS } from '#src/app.ts';
import { NOW } from '#test/support/now.ts';
import { testApp } from '#test/support/review-fixes-fixtures.ts';

const login = (password: string, address?: string) =>
  testApp.app.request('/api/auth/login', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(hasText(address) && { 'x-forwarded-for': `${address}, 10.0.0.1` }),
    },
    body: JSON.stringify({ password }),
  });

describe('signing in', () => {
  it('makes an address wait after too many wrong passwords', async () => {
    for (let attempt = 0; attempt < SIGN_IN_ATTEMPTS; attempt += 1) {
      expect(await login('wrong', '192.0.2.1')).toHaveProperty('status', 401);
    }
    const blocked = await login('secret', '192.0.2.1');
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({
      error: 'Too many wrong passwords. Try again in a few minutes.',
    });
    expect(await login('secret', '192.0.2.2')).toHaveProperty('status', 200);
    expect(await login('secret')).toHaveProperty('status', 200);

    testApp.setNow(new Date(NOW.getTime() + SIGN_IN_WINDOW_MS + 1));
    expect(await login('secret', '192.0.2.1')).toHaveProperty('status', 200);
  });
});
