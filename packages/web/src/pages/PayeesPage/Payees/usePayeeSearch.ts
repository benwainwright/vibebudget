import { useState } from 'react';

export function usePayeeSearch(linked: string) {
  const [search, setSearch] = useState(linked);
  const [isSearched, setIsSearched] = useState(false);
  const searchFor = (text: string) => {
    setIsSearched(true);
    setSearch(text);
  };
  return { search, searchFor, isSearched };
}
