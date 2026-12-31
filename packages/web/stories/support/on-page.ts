import { readProperty } from '@budget/core';
import type { Replies } from './chosen-replies.ts';

export interface PageSetting {
  readonly at?: string;
  readonly path?: string;
  readonly replies?: Replies;
}

const HEIGHT_IN_DOCS = 640;

const isReplies = (value: unknown): value is Replies => typeof value === 'object' && value !== null;

const isText = (value: unknown): value is string => typeof value === 'string';

export const onPage = (page: PageSetting) => ({ page, docs: { story: { inline: false, height: HEIGHT_IN_DOCS } } });

export function readReplies(parameters: unknown): Replies {
  const replies = readProperty(readProperty(parameters, 'page'), 'replies');
  return isReplies(replies) ? replies : {};
}

export function buildAddressIn(parameters: unknown) {
  const page = readProperty(parameters, 'page');
  const [at, path] = [readProperty(page, 'at'), readProperty(page, 'path')];
  if (!isText(at)) {
    return { at: '/', path: null };
  }
  return { at, path: isText(path) ? path : new URL(at, location.origin).pathname };
}
