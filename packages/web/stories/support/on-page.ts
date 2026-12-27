import { propertyOf } from '@budget/core';
import type { Replies } from './chosen-replies.ts';

export interface PageSetting {
  readonly at?: string;
  readonly path?: string;
  readonly replies?: Replies;
}

const HEIGHT_IN_DOCS = 640;

const isReplies = (value: unknown): value is Replies => typeof value === 'object' && value !== null;

const isText = (value: unknown): value is string => typeof value === 'string';

export const onPage = (page: PageSetting) => ({
  page,
  docs: { story: { inline: false, height: HEIGHT_IN_DOCS } },
});

export function repliesIn(parameters: unknown): Replies {
  const replies = propertyOf(propertyOf(parameters, 'page'), 'replies');
  return isReplies(replies) ? replies : {};
}

export function addressIn(parameters: unknown) {
  const page = propertyOf(parameters, 'page');
  const [at, path] = [propertyOf(page, 'at'), propertyOf(page, 'path')];
  if (!isText(at)) {
    return { at: '/', path: null };
  }
  return { at, path: isText(path) ? path : new URL(at, location.origin).pathname };
}
