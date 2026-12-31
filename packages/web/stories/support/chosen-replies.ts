import { readProperty } from '@budget/core';

export type Replies = Readonly<Record<string, unknown>>;

const chosen: { replies: Replies } = { replies: {} };

export function chooseReplies(replies: Replies) {
  chosen.replies = replies;
}

export function findChosenReply(asked: string, address: URL): unknown {
  const reply = readProperty(chosen.replies, asked);
  return typeof reply === 'function' ? Reflect.apply(reply, undefined, [address]) : reply;
}
