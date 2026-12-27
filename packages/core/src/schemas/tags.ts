import { z } from 'zod';

const MAX_TAG_LENGTH = 40;

export const MAX_TAGS = 20;

export const normaliseTag = (tag: string) =>
  tag
    .trim()
    .replace(/^[#\s]+/, '')
    .replaceAll(/\s+/g, ' ')
    .toLowerCase();

export const tagSchema = z
  .string()
  .transform(normaliseTag)
  .pipe(
    z
      .string()
      .min(1, 'A tag can’t be empty')
      .max(MAX_TAG_LENGTH, `Keep tags to ${String(MAX_TAG_LENGTH)} characters`),
  );

export const tagsSchema = z
  .array(tagSchema)
  .transform((tags) => [...new Set(tags)])
  .pipe(z.array(z.string()).max(MAX_TAGS, `A transaction can have up to ${String(MAX_TAGS)} tags`));
