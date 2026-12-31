import { useEffect, useState } from 'react';
import { buildGrammarFor } from './grammar-for.ts';
import type { QueryInputProperties } from './types.ts';

const PAUSE_MS = 400;

type SearchTextInput = Pick<QueryInputProperties, 'value' | 'onSearch' | 'onSet' | 'onChange' | 'rule'>;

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

function runAfterPause(work: () => void) {
  const timer = setTimeout(work, PAUSE_MS);
  return () => {
    clearTimeout(timer);
  };
}

function useTypedText(value: string) {
  const [typed, setTyped] = useState(value);
  const [searched, setSearched] = useState(value);
  if (value !== searched) {
    setSearched(value);
    if (value !== typed.trim()) {
      setTyped(value);
    }
  }
  return [typed, setTyped] as const;
}

export function useSearchText({ value, onSearch, onSet, onChange, rule = false }: SearchTextInput) {
  const [text, setTyped] = useTypedText(value);
  const [paused, setPaused] = useState(true);
  const { isSetting, ...grammar } = buildGrammarFor({ text, rule, canSet: onSet !== undefined });
  const parsed = grammar.parse(text);

  useEffect(
    () =>
      runAfterPause(() => {
        setPaused(true);
        searchFor({ isWanted: parsed.ok && !isSetting && text.trim() !== value, text, onSearch });
      }),
    [text, parsed.ok, isSetting, value, onSearch],
  );

  const setText = (next: string) => {
    setTyped(next);
    onChange?.(next);
  };
  const search = () => {
    setPaused(true);
    searchFor({ isWanted: parsed.ok, text, onSearch: isSetting ? onSet : onSearch });
  };
  const problem = text !== '' && paused && !parsed.ok ? parsed.error.message : null;
  return { grammar, isSetting, text, setText, setPaused, problem, search };
}
