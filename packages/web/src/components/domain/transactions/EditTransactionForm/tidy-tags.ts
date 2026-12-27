import { normaliseTag } from '@budget/core';

export const tidyTags = (tags: string[]) => [
  ...new Set(tags.map((tag) => normaliseTag(tag)).filter(Boolean)),
];
