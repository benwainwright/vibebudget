import type { Minor } from '@budget/core';
import type { Choice } from './category-choice.ts';

export interface CategoryOption {
  readonly value: string;
  readonly label: string;
  readonly available: Minor | null;
  readonly needs: Minor;
}

export interface OptionGroup {
  readonly label: string;
  readonly title: string;
  readonly options: CategoryOption[];
}

const optionOf = ({ id, name, available, needs }: Choice): CategoryOption => ({
  value: id,
  label: name,
  available,
  needs,
});

function entriesOf(group: string, choices: readonly Choice[]): (CategoryOption | OptionGroup)[] {
  const options = choices
    .filter((choice) => choice.group === group)
    .map((choice) => optionOf(choice));
  return group === '' ? options : [{ label: group, title: group, options }];
}

export function selectOptions(choices: readonly Choice[]): (CategoryOption | OptionGroup)[] {
  const groups = new Set(choices.map(({ group }) => group));
  return [...groups].flatMap((group) => entriesOf(group, choices));
}
