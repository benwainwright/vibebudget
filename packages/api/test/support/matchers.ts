import { expect } from 'vitest';

export const anyText: unknown = expect.any(String);
export const anyList: unknown = expect.any(Array);
export const textMatching = (pattern: RegExp): unknown => expect.stringMatching(pattern);
export const textContaining = (text: string): unknown => expect.stringContaining(text);
export const including = (values: Record<string, unknown>): unknown =>
  expect.objectContaining(values);
export const listContaining = (values: readonly unknown[]): unknown =>
  expect.arrayContaining([...values]);
