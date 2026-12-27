import { Notice } from '#src/components/core/Notice.tsx';

interface MissingPotsProperties {
  readonly count: number;
}

export function MissingPots({ count }: MissingPotsProperties) {
  const pots = count === 1 ? 'A pot that is' : `${String(count)} pots that are`;
  return (
    <Notice
      type="warning"
      title={`${pots} chosen here no longer exist in Monzo. Choose another.`}
    />
  );
}
