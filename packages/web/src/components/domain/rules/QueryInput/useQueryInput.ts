import { required } from '@budget/core';
import { useId, type ChangeEvent } from 'react';
import { suggestionKeys } from './suggestion-keys.ts';
import type { QueryInputProperties, QuerySuggestion } from './types.ts';
import { useCompletion } from './useCompletion.ts';
import { useCursor } from './useCursor.ts';
import { useSearchText } from './useSearchText.ts';
import { useSuggestions } from './useSuggestions.ts';

export function useQueryInput({ valuesFor, ...properties }: QueryInputProperties) {
  const listId = `${useId()}-suggestions`;
  const { grammar, text, setText, setPaused, problem, search } = useSearchText(properties);
  const { input, mirror, cursor, setCursor, moveCursor, track } = useCursor(text.length);
  const { completion, take } = useCompletion({ complete: grammar.complete, text, cursor });
  const choices = useSuggestions({ completion, valuesFor });

  const accept = (suggestion: QuerySuggestion) => {
    const next = take(suggestion);
    setText(next.text);
    moveCursor(next.cursor);
    choices.restart();
  };
  const acceptActive = () => {
    accept(required(choices.suggestions[choices.activeIndex]));
  };
  const type = (event: ChangeEvent<HTMLInputElement>) => {
    setText(event.target.value);
    setPaused(false);
    setCursor(required(event.target.selectionStart));
    choices.restart();
  };
  const searchNow = () => {
    choices.dismiss();
    search();
  };
  const onKeyDown = suggestionKeys({ ...choices, onAccept: acceptActive, onSearch: searchNow });
  return {
    listId,
    text,
    problem,
    input,
    mirror,
    track,
    completion,
    choices,
    accept,
    type,
    onKeyDown,
  };
}
