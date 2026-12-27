import { useState } from 'react';
import {
  followChoice,
  type Choice,
} from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import type { ChoosingProperties } from '#src/components/domain/categories/CategorySelect/types.ts';
import { useCategoryChoices } from '#src/components/domain/categories/CategorySelect/useCategoryChoices.ts';

function matching(choices: readonly Choice[], search: string): readonly Choice[] {
  const typed = search.trim().toLowerCase();
  return choices.filter(
    ({ name, group }) => name.toLowerCase().includes(typed) || group.toLowerCase().includes(typed),
  );
}

const inGroups = (shown: readonly Choice[]) =>
  [...new Set(shown.map(({ group }) => group))].map((name) => ({
    name,
    choices: shown.filter(({ group }) => group === name),
  }));

export function useCategorySheet({ onChange, ...choosing }: ChoosingProperties) {
  const [search, setSearch] = useState('');
  const shown = matching(useCategoryChoices(choosing), search);
  return {
    search,
    setSearch,
    shown,
    groups: inGroups(shown),
    onPick: ({ id }: Choice) => {
      followChoice(id, { onChange, onSplit: choosing.onSplit });
    },
  };
}
