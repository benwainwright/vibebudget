import { useId, type ChangeEvent } from 'react';
import { joinSuggestion } from './join-suggestion.ts';
import { suggestionKeys } from './suggestion-keys.ts';
import type { QueryInputProperties, QuerySuggestion } from './types.ts';
import { useCursor } from './useCursor.ts';
import { useSearchText } from './useSearchText.ts';
import { useSuggestions } from './useSuggestions.ts';

export function useQueryInput({ valuesFor, ...properties }: QueryInputProperties) {
  const listId = `${useId()}-suggestions`;
  const { grammar, text, setText, setPaused, problem, search } = useSearchText(properties);
  const { input, mirror, cursor, setCursor, moveCursor, track } = useCursor(text.length);
  const completion = grammar.complete(text, cursor);
  const choices = useSuggestions({ completion, valuesFor });

  const accept = (suggestion: QuerySuggestion) => {
    const next = joinSuggestion({ text, completion, suggestion });
    setText(next.text);
    moveCursor(next.cursor);
    choices.setActive(0);
  };
  const type = (event: ChangeEvent<HTMLInputElement>) => {
    setText(event.target.value);
    setPaused(false);
    setCursor(event.target.selectionStart as number);
    choices.setDismissed(false);
    choices.setActive(0);
  };
  const dismiss = () => {
    choices.setDismissed(true);
  };
  const onKeyDown = suggestionKeys({
    isShowing: choices.isShowing,
    isPicking: choices.isPicking,
    onStep: choices.step,
    onAccept: () => {
      accept(choices.suggestions[choices.activeIndex] as QuerySuggestion);
    },
    onDismiss: dismiss,
    onSearch: () => {
      dismiss();
      search();
    },
  });
  return { listId, text, problem, input, mirror, track, completion, choices, accept, type, onKeyDown };
}
