import styles from './ScrollMark.module.css';
import { useScrollMark } from './useScrollMark.ts';

export function ScrollMark() {
  const { place, isScrolling } = useScrollMark();
  return (
    place && (
      <div aria-hidden className={styles['track']} data-scroll-mark={isScrolling ? 'shown' : 'hidden'}>
        <div className={styles['mark']} style={{ ...place, translate: `0 -${place.top}` }} />
      </div>
    )
  );
}
