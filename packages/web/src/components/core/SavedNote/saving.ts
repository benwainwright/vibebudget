export interface Saving {
  readonly isSuccess: boolean;
  readonly submittedAt: number;
}

export const savingOf = <T extends object>(
  { isSuccess, submittedAt, variables }: Saving & { readonly variables: T | undefined },
  key: keyof T,
): Saving => ({
  isSuccess: isSuccess && variables !== undefined && Object.hasOwn(variables, key),
  submittedAt,
});
