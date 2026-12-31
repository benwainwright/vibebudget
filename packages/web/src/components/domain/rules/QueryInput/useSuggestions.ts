import { useState } from 'react';
import type { QueryCompletion } from '@budget/core';
import { isDateField, suggest } from './suggest.ts';
import type { ValuesFor } from './types.ts';

interface SuggestionsInput {
  readonly completion: QueryCompletion;
  readonly listValues: ValuesFor;
}

const NONE_CHOSEN = -1;

const canPick = ({ expect, field }: QueryCompletion) => ['value', 'assigned'].includes(expect) && isDateField(field);

const stepWithin = ({ from, by, count }: { from: number; by: 1 | -1; count: number }) =>
  from === NONE_CHOSEN && by === -1 ? count - 1 : (from + by + count) % count;

function useWanted() {
  const [focused, setFocused] = useState(false);
  const [wanted, setWanted] = useState(false);
  const [active, setActive] = useState(NONE_CHOSEN);
  const createWant = (isWanted: boolean) => () => {
    setWanted(isWanted);
    setActive(NONE_CHOSEN);
  };
  const dismiss = createWant(false);
  const track = (isFocused: boolean) => {
    setFocused(isFocused);
    if (!isFocused) {
      dismiss();
    }
  };
  return { isOpen: focused && wanted, active, setActive, track, dismiss, restart: createWant(true) };
}

export function useSuggestions({ completion, listValues }: SuggestionsInput) {
  const { isOpen, active, setActive, ...wanting } = useWanted();
  const suggestions = isOpen ? suggest(completion, listValues) : [];
  const activeIndex = Math.min(active, suggestions.length - 1);
  return {
    ...wanting,
    suggestions,
    isPicking: isOpen && canPick(completion),
    isShowing: suggestions.length > 0,
    isChosen: activeIndex >= 0,
    activeIndex,
    step: (by: 1 | -1) => {
      setActive((current) => stepWithin({ from: current, by, count: suggestions.length }));
    },
  };
}
