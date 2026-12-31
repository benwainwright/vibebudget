import { createPortal } from 'react-dom';
import { buildTipPlace } from './tip-place.ts';
import styles from './Tips.module.css';
import { useTips } from './useTips.ts';

export function Tips() {
  const { shown } = useTips();
  return (
    shown &&
    createPortal(
      <div role="tooltip" aria-hidden data-bubble className={styles['tip']} style={buildTipPlace(shown.place)}>
        {shown.text}
      </div>,
      document.body,
    )
  );
}
