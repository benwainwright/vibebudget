export const isText = (value: unknown): value is string => typeof value === 'string';

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

export const isListOf = <Item>(
  value: unknown,
  isItem: (item: unknown) => item is Item,
): value is Item[] => Array.isArray(value) && value.every((item: unknown) => isItem(item));

export const isTextList = (value: unknown): value is string[] => isListOf(value, isText);
