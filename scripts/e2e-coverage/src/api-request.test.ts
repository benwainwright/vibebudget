import { IncomingMessage } from 'node:http';
import { Socket } from 'node:net';
import { describe, expect, it } from 'bun:test';
import { describeRequest } from './api-request.ts';

const requestWith = (fields: Partial<IncomingMessage>) => ({
  request: Object.assign(new IncomingMessage(new Socket()), fields),
});

describe('describing a request to the API', () => {
  it('knows one from the browser, and drops its query', () => {
    const message = requestWith({
      method: 'GET',
      url: '/api/budget?month=2026-12',
      headers: { 'sec-fetch-mode': 'cors' },
    });
    expect(describeRequest(message)).toEqual({
      method: 'GET',
      path: '/api/budget',
      isFromBrowser: true,
    });
  });

  it('knows one that a test made itself', () => {
    const message = requestWith({
      method: 'POST',
      url: '/api/import',
      headers: { 'user-agent': 'Chrome' },
    });
    expect(describeRequest(message)).toEqual({
      method: 'POST',
      path: '/api/import',
      isFromBrowser: false,
    });
  });

  it('copes with a request that has no method or address', () => {
    const message = requestWith({});
    delete message.request.method;
    delete message.request.url;
    expect(describeRequest(message)).toEqual({ method: '', path: '/', isFromBrowser: false });
  });

  it('uses the root path for an explicitly absent address', () => {
    const message = requestWith({ method: 'GET' });
    Object.defineProperty(message.request, 'url', { value: undefined });
    expect(describeRequest(message)).toEqual({ method: 'GET', path: '/', isFromBrowser: false });
  });

  it.each([undefined, null, 'request', {}, { request: {} }])('ignores %o', (message) => {
    expect(describeRequest(message)).toBeUndefined();
  });
});
