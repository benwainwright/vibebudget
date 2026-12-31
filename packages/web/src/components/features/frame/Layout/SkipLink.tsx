import { MAIN } from './main-id.ts';
import { requirePresent } from '@budget/core';
import { clsx } from 'clsx';
import styles from './Layout.module.css';
import { useIsTabbing } from './useIsTabbing.ts';

export function SkipLink() {
  const isTabbing = useIsTabbing();
  return (
    <a
      href={`#${MAIN}`}
      className={clsx(styles['skipLink'], isTabbing && styles['skipLinkShown'])}
      onClick={(event) => {
        event.preventDefault();
        requirePresent(document.querySelector<HTMLElement>(`#${MAIN}`)).focus({ preventScroll: true });
      }}
    >
      Skip to content
    </a>
  );
}
