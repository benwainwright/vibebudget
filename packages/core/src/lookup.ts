interface Lookup<Values, Key extends keyof Values> {
  values: Values;
  key: Key;
}

const readValue = <Values, Key extends keyof Values>(lookup: Lookup<Values, Key>): Values[Key] =>
  lookup.values[lookup.key];

export const valueFor = <Values extends object, Key extends keyof Values>(
  values: Values,
  key: Key,
): Values[Key] => readValue({ values, key });

export const valueIfKnown = <Value>(
  values: Readonly<Partial<Record<string, Value>>>,
  key: string,
): Value | undefined => (Object.hasOwn(values, key) ? readValue({ values, key }) : undefined);

const failAsMissing = (): never => {
  throw new Error('A value that should always be there is missing');
};

export const required = <Value>(value: Value): NonNullable<Value> => value ?? failAsMissing();

const failAsWrongType = (): never => {
  throw new Error('A value is not of the type it should always be');
};

export const narrowed = <Value, Narrow extends Value>(
  value: Value,
  isNarrow: (value: Value) => value is Narrow,
): Narrow => (isNarrow(value) ? value : failAsWrongType());

export const isAnyOf = <const Item>(items: readonly Item[], value: unknown): value is Item =>
  items.some((item) => item === value);

export const isKeyOf = <Values extends object>(
  values: Values,
  key: PropertyKey,
): key is Extract<keyof Values, string> => typeof key === 'string' && Object.hasOwn(values, key);

export const keysOf = <Values extends object>(values: Values): Extract<keyof Values, string>[] =>
  Object.keys(values).filter((key) => isKeyOf(values, key));

export const propertyOf = (value: unknown, key: string): unknown =>
  typeof value === 'object' && value !== null ? Reflect.get(value, key) : undefined;

export const recordOf = <const Key extends string, Value>(
  keys: readonly Key[],
  valueOf: (key: Key) => Value,
): Record<Key, Value> =>
  narrowed(
    Object.fromEntries(keys.map((key) => [key, valueOf(key)])),
    (values): values is Record<Key, Value> => keys.every((key) => Object.hasOwn(values, key)),
  );
