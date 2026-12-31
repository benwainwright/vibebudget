import type { RecurringSummary } from '@budget/core';
import { Link } from 'react-router';
import { getClause, searchLink } from '#src/lib/search-link.ts';

interface MatchesProperties {
  readonly series: RecurringSummary;
}

export function Matches({ series }: MatchesProperties) {
  return (
    <Link to={searchLink(getClause('schedule', series.name))} style={{ fontSize: '0.75rem' }}>
      {series.matched} match{series.matched === 1 ? '' : 'es'}
    </Link>
  );
}
