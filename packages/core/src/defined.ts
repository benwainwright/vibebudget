import { narrowed } from './lookup.ts';
export type PossiblyUndefined<Values> = { [Key in keyof Values]?: Values[Key] | undefined };

type Defined<Values> = {
  [Key in keyof Values as undefined extends Values[Key] ? never : Key]: Values[Key];
} & {
  [Key in keyof Values as undefined extends Values[Key] ? Key : never]?: Exclude<
    Values[Key],
    undefined
  >;
};

const hasNothingUndefined = <Values extends object>(values: object): values is Defined<Values> =>
  Object.values(values).every((value) => value !== undefined);

export const definedOnly = <const Values extends object>(values: Values): Defined<Values> =>
  narrowed(
    Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)),
    hasNothingUndefined<Values>,
  );
