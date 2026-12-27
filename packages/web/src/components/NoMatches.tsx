import { Announced } from './Announced/Announced.tsx';
import { Muted } from './Muted.tsx';

interface NoMatchesProperties {
  readonly what: string;
  readonly search: string;
}

export function NoMatches({ what, search }: NoMatchesProperties) {
  const text = `No ${what} match “${search.trim()}”.`;
  return (
    <>
      <Announced atOnce text={text} />
      <Muted>{text}</Muted>
    </>
  );
}
