import { useEffect, useState } from 'react';
import { GRAMMARS } from '../QueryText/grammars.ts';
import type { QueryInputProperties } from './types.ts';

const PAUSE_MS = 400;

type SearchTextInput = Pick<QueryInputProperties, 'value' | 'onSearch' | 'onChange' | 'rule'>;

export function useSearchText({ value, onSearch, onChange, rule = false }: SearchTextInput) {
  const grammar = GRAMMARS[rule ? 'rule' : 'search'];
  const [text, setTyped] = useState(value);
  const [paused, setPaused] = useState(true);
  const [searched, setSearched] = useState(value);
  if (value !== searched) {
    setSearched(value);
    if (value !== text.trim()) setTyped(value);
  }
  const parsed = grammar.parse(text);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPaused(true);
      if (parsed.ok && text.trim() !== value) onSearch?.(text.trim());
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [text, parsed.ok, value, onSearch]);

  const setText = (next: string) => {
    setTyped(next);
    onChange?.(next);
  };
  const search = () => {
    setPaused(true);
    if (parsed.ok) onSearch?.(text.trim());
  };
  return { grammar, text, setText, setPaused, problem: !parsed.ok && paused ? parsed.error.message : null, search };
}
