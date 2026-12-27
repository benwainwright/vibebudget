import { Explained } from '#src/components/Explained/Explained.tsx';
import { SpokenOnly } from '#src/components/SpokenOnly/SpokenOnly.tsx';
import { SlimPill } from './SlimPill.tsx';

interface SplitPillProperties {
  readonly parts: string;
}

export function SplitPill({ parts }: SplitPillProperties) {
  return (
    <Explained label="What it’s split into" text={parts}>
      <SlimPill>Split</SlimPill>
      <SpokenOnly>: {parts}</SpokenOnly>
    </Explained>
  );
}
