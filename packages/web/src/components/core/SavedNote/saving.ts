export interface Saving {
  readonly isSuccess: boolean;
  readonly submittedAt: number;
}

export const buildSavingOf = <Value extends object>(
  { isSuccess, submittedAt, variables }: Saving & { readonly variables: Value | undefined },
  key: keyof Value,
): Saving => ({ isSuccess: isSuccess && variables !== undefined && Object.hasOwn(variables, key), submittedAt });
