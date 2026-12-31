import { CHANGE_KEY_HEADER } from '@budget/core';
import { onlineManager } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'bun:test';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { fetchOrKeep } from '#src/offline/fetch-or-keep.ts';
import { runInTurn } from '#src/offline/in-turn.ts';
import type { NotSentError } from '#src/offline/not-sent-error.ts';
import { sendOnce } from '#src/offline/sent-once.ts';
import { UnreachableError } from '#src/offline/unreachable-error.ts';
import { mockApi } from '#test/support/harness.tsx';
import { goOffline, signInAs } from '#test/support/offline.ts';

const failWith = (error: Error) => {
  const fetch = vi.fn().mockRejectedValue(error);
  vi.stubGlobal('fetch', fetch);
  return fetch;
};

const failure = async (work: Promise<unknown>): Promise<unknown> => {
  try {
    return await work;
  } catch (error) {
    return error;
  }
};

const accounts = () => unwrap(client.accounts.$get());

const addGroup = () => unwrap(client.groups.$post({ json: { name: 'Bills' } }, sendOnce()));

describe('asking the server', () => {
  it('asks the browser to revalidate API reads and leaves writes alone', async () => {
    signInAs('ben');
    const api = mockApi({ 'GET /api/accounts': [], 'POST /api/groups': { name: 'Bills' } });
    await accounts();
    await addGroup();
    expect(api.fetch.mock.calls.at(0)?.[1]?.cache).toBe('no-cache');
    expect(api.fetch.mock.calls.at(1)?.[1]?.cache).toBeUndefined();
  });

  it('goes offline when it can’t be reached, or takes too long', async () => {
    for (const error of [new TypeError('Failed to fetch'), new DOMException('Too slow', 'TimeoutError')]) {
      onlineManager.setOnline(true);
      failWith(error);
      expect(await failure(accounts())).toEqual(new UnreachableError());
      expect(onlineManager.isOnline()).toBe(false);
    }
  });

  it('stays online when something else goes wrong', async () => {
    failWith(new RangeError('A mistake'));
    expect(await failure(accounts())).toEqual(new RangeError('A mistake'));
    expect(onlineManager.isOnline()).toBe(true);
  });

  it('still tries to sign in while offline', async () => {
    const api = mockApi({ 'POST /api/auth/login': { token: 'new' } });
    goOffline();
    const answer = await fetchOrKeep(`${location.origin}/api/auth/login`, { method: 'POST' });
    expect(await answer.json()).toEqual({ token: 'new' });
    expect(api.requests).toHaveLength(1);
  });

  it('asks without any options', async () => {
    mockApi({ 'GET /api/accounts': [] });
    const answer = await fetchOrKeep(`${location.origin}/api/accounts`);
    expect(answer.ok).toBe(true);
  });
});

describe('a change while offline', () => {
  it('isn’t sent, and says nothing was changed', async () => {
    const api = mockApi({});
    signInAs('ben');
    goOffline();
    const error = await failure(addGroup());
    expect(error).toMatchObject({
      wasTried: false,
      message: 'That needs a connection, so nothing was changed. Try it again once you’re back online.',
      changes: [{ method: 'POST', path: '/api/groups', body: { name: 'Bills' } }],
    });
    expect((error as NotSentError).changes[0]?.id).toMatch(/^[\da-f-]{36}$/);
    expect(api.requests).toHaveLength(0);
  });

  it('may have been made when the connection drops on the way', async () => {
    const fetch = failWith(new TypeError('Failed to fetch'));
    signInAs('ben');
    const error = await failure(unwrap(client.groups[':id'].$delete({ param: { id: 'g1' }, query: { moveTo: 'g2' } })));
    expect(error).toMatchObject({ wasTried: true, changes: [{ id: null, path: '/api/groups/g1?moveTo=g2', body: undefined }] });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('carries the key it was first tried with', async () => {
    const fetch = failWith(new TypeError('Failed to fetch'));
    signInAs('ben');
    const error = await failure(addGroup());
    const [[, init]] = fetch.mock.calls as unknown as [[string, RequestInit]];
    expect((error as NotSentError).changes[0]?.id).toBe(new Headers(init.headers).get(CHANGE_KEY_HEADER));
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
});

describe('changes made in turn', () => {
  it('are kept together when offline', async () => {
    signInAs('ben');
    goOffline();
    const error = await failure(runInTurn([addGroup, addGroup]));
    expect((error as NotSentError).changes).toHaveLength(2);
  });

  it('are done one after another when online, stopping at a refusal', async () => {
    mockApi({ 'POST /api/groups': { id: 'g1' } });
    signInAs('ben');
    await expect(runInTurn([addGroup, addGroup])).resolves.toBeUndefined();
    const second = vi.fn(addGroup);
    await expect(runInTurn([() => Promise.reject(new Error('Refused')), second])).rejects.toThrow('Refused');
    expect(second).not.toHaveBeenCalled();
  });
});
