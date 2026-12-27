import { Muted } from './Muted.tsx';

interface NoMatchesProperties {
  readonly what: string;
  readonly search: string;
}

export function NoMatches({ what, search }: NoMatchesProperties) {
  return (
    <Muted>
      No {what} match “{search.trim()}”.
    </Muted>
  );
}
