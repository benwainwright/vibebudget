import { hasText } from '@budget/core';
import { Notice } from '#src/components/core/Notice.tsx';
import { NoMatches } from '#src/components/core/NoMatches.tsx';

interface NoSourcesProperties {
  readonly find: string;
}

export function NoSources({ find }: NoSourcesProperties) {
  return hasText(find.trim()) ? (
    <NoMatches what="categories" search={find} />
  ) : (
    <Notice type="warning" title="No category has money left to move this month." />
  );
}
