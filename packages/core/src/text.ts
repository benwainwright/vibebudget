export const hasText = <Text extends string>(value: Text | null | undefined): value is Text =>
  value !== null && value !== undefined && value !== '';
