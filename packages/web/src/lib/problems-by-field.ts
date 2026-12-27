interface Checked {
  readonly success: boolean;
  readonly error?: {
    readonly issues: readonly { readonly path: readonly PropertyKey[]; readonly message: string }[];
  };
}

export function problemsByField({ error }: Checked): Record<string, string | undefined> {
  const problems = (error?.issues ?? []).map(({ path, message }): [string, string] => [
    String(path[0]),
    message,
  ]);
  return Object.fromEntries(problems.toReversed());
}
