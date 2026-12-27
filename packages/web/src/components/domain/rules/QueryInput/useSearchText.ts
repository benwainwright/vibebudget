import { useEffect, useState } from 'react';
import { GRAMMARS } from '#src/components/domain/rules/QueryText/grammars.ts';
import type { QueryInputProperties } from './types.ts';

const PAUSE_MS = 400;

type SearchTextInput = Pick<QueryInputProperties, 'value' | 'onSearch' | 'onChange' | 'rule'>;

interface SearchRequest {
  readonly onSearch: QueryInputProperties['onSearch'] | undefined;
  readonly isWanted: boolean;
  readonly text: string;
}

function searchFor({ isWanted, text, onSearch }: SearchRequest) {
  if (isWanted) {
    onSearch?.(text.trim());
  }
}

function afterPause(work: () => void) {
  const timer = setTimeout(work, PAUSE_MS);
  return () => {
    clearTimeout(timer);
  };
}

export function useSearchText({ value, onSearch, onChange, rule = false }: SearchTextInput) {
  const grammar = GRAMMARS[rule ? 'rule' : 'search'];
  const [text, setTyped] = useState(value);
  const [paused, setPaused] = useState(true);
  const [searched, setSearched] = useState(value);
  if (value !== searched) {
    setSearched(value);
    if (value !== text.trim()) {
      setTyped(value);
    }
  }
  const parsed = grammar.parse(text);

  useEffect(
    () =>
      afterPause(() => {
        setPaused(true);
        searchFor({ isWanted: parsed.ok && text.trim() !== value, text, onSearch });
      }),
    [text, parsed.ok, value, onSearch],
  );

  const setText = (next: string) => {
    setTyped(next);
    onChange?.(next);
  };
  const search = () => {
    setPaused(true);
    searchFor({ isWanted: parsed.ok, text, onSearch });
  };
  return {
    grammar,
    text,
    setText,
    setPaused,
    problem: text !== '' && paused && !parsed.ok ? parsed.error.message : null,
    search,
  };
}
