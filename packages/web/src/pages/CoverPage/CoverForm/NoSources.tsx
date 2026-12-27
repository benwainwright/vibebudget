import { hasText } from '@budget/core';
import { Alert } from 'antd';
import { NoMatches } from '#src/components/NoMatches.tsx';

interface NoSourcesProperties {
  readonly find: string;
}

export function NoSources({ find }: NoSourcesProperties) {
  return hasText(find.trim()) ? (
    <NoMatches what="categories" search={find} />
  ) : (
    <Alert type="warning" title="No category has money left to move this month." />
  );
}
