import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import { CutShort } from '#src/components/core/CutShort.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import styles from './TransferPlaces.module.css';

const NAMED = 2;

interface TransferPlacesProperties {
  readonly places: readonly string[];
}

export function TransferPlaces({ places }: TransferPlacesProperties) {
  const more = places.length - NAMED;
  return (
    <CutShort className={styles['places']} text={places.join(', ')} data-testid="transfer-places">
      <SpokenOnly>{places.join(', ')}</SpokenOnly>
      <span aria-hidden className={styles['names']}>
        <Muted>{places.slice(0, NAMED).join(', ')}</Muted>
      </span>
      {more > 0 && (
        <span aria-hidden>
          <Muted>{`+${String(more)}`}</Muted>
        </span>
      )}
    </CutShort>
  );
}
