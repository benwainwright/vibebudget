export function omit<Values extends object, Key extends keyof Values>(values: Values, keys: readonly Key[]): Omit<Values, Key> {
  const left: readonly PropertyKey[] = keys;
  return Object.fromEntries(Object.entries(values).filter(([key]) => !left.includes(key))) as Omit<Values, Key>;
}
