interface Lookup<Values, Key extends keyof Values> {
  values: Values;
  key: Key;
}

const readValue = <Values, Key extends keyof Values>(lookup: Lookup<Values, Key>): Values[Key] => lookup.values[lookup.key];

export const valueFor = <Values extends object, Key extends keyof Values>(values: Values, key: Key): Values[Key] =>
  readValue({ values, key });

export const valueIfKnown = <Value>(values: Readonly<Partial<Record<string, Value>>>, key: string): Value | undefined =>
  Object.hasOwn(values, key) ? readValue({ values, key }) : undefined;

const failAsMissing = (): never => {
  throw new Error('A value that should always be there is missing');
};

export const required = <Value>(value: Value): NonNullable<Value> => value ?? failAsMissing();
