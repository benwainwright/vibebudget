import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import { useAnnouncer } from './useAnnouncer.ts';

export function Announcer() {
  const { spoken } = useAnnouncer();
  return (
    <div role="status" data-testid="announcer">
      <SpokenOnly>{spoken}</SpokenOnly>
    </div>
  );
}
