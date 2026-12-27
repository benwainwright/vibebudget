export const sortUnique = (names: string[]): string[] =>
  [...new Set(names)].toSorted((first, second) => first.localeCompare(second));
