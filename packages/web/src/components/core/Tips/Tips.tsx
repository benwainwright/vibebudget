import { createPortal } from 'react-dom';
import { tipPlace } from './tip-place.ts';
import styles from './Tips.module.css';
import { useTips } from './useTips.ts';

export function Tips() {
  const { shown } = useTips();
  return (
    shown &&
    createPortal(
      <div
        role="tooltip"
        aria-hidden
        data-bubble
        className={styles['tip']}
        style={tipPlace(shown.place)}
      >
        {shown.text}
      </div>,
      document.body,
    )
  );
}
