import { useState } from 'react';
import type { QueryCompletion } from '@budget/core';
import { isDateField, suggest } from './suggest.ts';
import type { ValuesFor } from './types.ts';

interface SuggestionsInput {
  readonly completion: QueryCompletion;
  readonly valuesFor: ValuesFor;
}

export function useSuggestions({ completion, valuesFor }: SuggestionsInput) {
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(0);
  const isOpen = focused && !dismissed;
  const isPicking = isOpen && ['value', 'assigned'].includes(completion.expect) && isDateField(completion.field);
  const suggestions = isOpen ? suggest(completion, valuesFor) : [];
  const step = (by: 1 | -1) => {
    setActive((current) => (current + by + suggestions.length) % suggestions.length);
  };
  const dismiss = () => {
    setDismissed(true);
  };
  const restart = () => {
    setDismissed(false);
    setActive(0);
  };
  return {
    suggestions,
    isPicking,
    isShowing: suggestions.length > 0,
    activeIndex: Math.min(active, suggestions.length - 1),
    setFocused,
    setActive,
    dismiss,
    restart,
    step,
  };
}
