import { hasText } from '@budget/core';
import { Notice } from '#src/components/core/Notice.tsx';
import { NoMatches } from '#src/components/core/NoMatches.tsx';

interface NoSourcesProperties {
  readonly find: string;
  readonly onSearch: (text: string) => void;
}

export function NoSources({ find, onSearch }: NoSourcesProperties) {
  return hasText(find.trim()) ? (
    <NoMatches what="categories" search={find} onSearch={onSearch} />
  ) : (
    <Notice type="warning" title="No category has money left to move this month." />
  );
}
