import { useState } from 'react';
import { followChoice, type Choice } from '#src/components/CategorySelect/category-choice.ts';
import type { ChoosingProperties } from '#src/components/CategorySelect/types.ts';
import { useCategoryChoices } from '#src/components/CategorySelect/useCategoryChoices.ts';

function matching(choices: readonly Choice[], search: string): readonly Choice[] {
  const typed = search.trim().toLowerCase();
  return choices.filter(({ name, group }) => name.toLowerCase().includes(typed) || group.toLowerCase().includes(typed));
}

export function useCategorySheet({ onChange, ...choosing }: ChoosingProperties) {
  const [search, setSearch] = useState('');
  return {
    search,
    setSearch,
    shown: matching(useCategoryChoices(choosing), search),
    pick: ({ id }: Choice) => {
      followChoice(id, { onChange, onSplit: choosing.onSplit });
    },
  };
}
