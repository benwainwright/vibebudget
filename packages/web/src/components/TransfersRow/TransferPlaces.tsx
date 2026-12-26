import { Muted } from '#src/components/Muted.tsx';
import styles from './TransferPlaces.module.css';

const NAMED = 2;

interface TransferPlacesProperties {
  readonly places: readonly string[];
}

export function TransferPlaces({ places }: TransferPlacesProperties) {
  const more = places.length - NAMED;
  return (
    <span className={styles['places']} title={places.join(', ')} data-testid="transfer-places">
      <span className={styles['names']}>
        <Muted>{places.slice(0, NAMED).join(', ')}</Muted>
      </span>
      {more > 0 && <Muted>{`+${String(more)}`}</Muted>}
    </span>
  );
}
