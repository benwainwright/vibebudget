import { IncomingMessage } from 'node:http';

export interface ApiRequest {
  method: string;
  path: string;
  isFromBrowser: boolean;
}

export function describeRequest(message: unknown): ApiRequest | undefined {
  if (
    typeof message !== 'object' ||
    message === null ||
    !('request' in message) ||
    !(message.request instanceof IncomingMessage)
  ) {
    return undefined;
  }
  const { method = '', url = '', headers } = message.request;
  return {
    method,
    path: new URL(url, 'http://localhost').pathname,
    isFromBrowser: headers['sec-fetch-mode'] !== undefined,
  };
}
