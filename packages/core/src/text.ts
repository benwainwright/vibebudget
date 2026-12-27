export const hasText = <Text extends string>(value: Text | null | undefined): value is Text =>
  value !== null && value !== undefined && value !== '';

export const describeOverspent = (names: readonly string[]): string =>
  names.length === 1
    ? `${names.join('')} is overspent`
    : `${String(names.length)} categories are overspent`;
