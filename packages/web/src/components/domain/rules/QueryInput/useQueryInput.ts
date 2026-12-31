import { hasText, requirePresent } from '@budget/core';
import { useId, type ChangeEvent } from 'react';
import { createSuggestionKeys } from './suggestion-keys.ts';
import type { QueryInputProperties, QuerySuggestion } from './types.ts';
import { useCompletion } from './useCompletion.ts';
import { useCursor } from './useCursor.ts';
import { useSearchText } from './useSearchText.ts';
import { useSuggestions } from './useSuggestions.ts';

interface ShownInput extends Pick<QueryInputProperties, 'error' | 'onSet'> {
  readonly isSetting: boolean;
  readonly mistake: string | null;
}

function buildShownState({ error, onSet, isSetting, mistake }: ShownInput) {
  const canReview = isSetting && onSet !== undefined;
  const isAboutText = canReview || onSet === undefined;
  const given = isAboutText && hasText(error) ? error : undefined;
  return { isSetting, canReview, isMistyped: mistake !== null, problem: mistake ?? given };
}

function useReadText(properties: Omit<QueryInputProperties, 'listValues'>) {
  const { isSetting, problem: mistake, ...read } = useSearchText(properties);
  return { ...read, shown: buildShownState({ ...properties, isSetting, mistake }) };
}

export function useQueryInput({ listValues, ...properties }: QueryInputProperties) {
  const listId = `${useId()}-suggestions`;
  const { grammar, text, setText, setPaused, search, shown } = useReadText(properties);
  const { input, mirror, cursor, setCursor, moveCursor, track } = useCursor(text.length);
  const { completion, take } = useCompletion({ complete: grammar.complete, text, cursor });
  const choices = useSuggestions({ completion, listValues });

  const accept = (suggestion: QuerySuggestion) => {
    const next = take(suggestion);
    setText(next.text);
    moveCursor(next.cursor);
    choices.restart();
  };
  const acceptActive = () => {
    accept(requirePresent(choices.suggestions[choices.activeIndex]));
  };
  const type = (event: ChangeEvent<HTMLInputElement>) => {
    setText(event.target.value);
    setPaused(false);
    setCursor(requirePresent(event.target.selectionStart));
    choices.restart();
  };
  const searchNow = () => {
    choices.dismiss();
    search();
  };
  const onKeyDown = createSuggestionKeys({ ...choices, onAccept: acceptActive, onSearch: searchNow });
  return { ...shown, listId, text, input, mirror, track, completion, choices, accept, type, onKeyDown, searchNow };
}
