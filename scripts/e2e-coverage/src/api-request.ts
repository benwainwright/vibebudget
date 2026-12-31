import { IncomingMessage } from 'node:http';

export interface ApiRequest {
  method: string;
  path: string;
  isFromBrowser: boolean;
}

export function describeRequest(message: unknown): ApiRequest | undefined {
  if (typeof message !== 'object' || message === null || !('request' in message) || !(message.request instanceof IncomingMessage)) {
    return undefined;
  }
  const { request } = message;
  return {
    method: request.method ?? '',
    path: new URL(request.url ?? '', 'http://localhost').pathname,
    isFromBrowser: request.headers['sec-fetch-mode'] !== undefined,
  };
}
