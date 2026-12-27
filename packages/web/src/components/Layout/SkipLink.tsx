import { required } from '@budget/core';
import styles from './Layout.module.css';

export const MAIN = 'main';

export function SkipLink() {
  return (
    <a
      href={`#${MAIN}`}
      className={styles['skipLink']}
      onClick={(event) => {
        event.preventDefault();
        required(document.querySelector<HTMLElement>(`#${MAIN}`)).focus();
      }}
    >
      Skip to content
    </a>
  );
}
