import { Link } from 'react-router';
import styles from './Layout.module.css';
import { PAGES } from './menu-pages.ts';
import type { useLayout } from './useLayout.ts';

type MainMenuProperties = Readonly<Pick<ReturnType<typeof useLayout>, 'page' | 'close' | 'warm'>>;

export function MainMenu({ page, close, warm }: MainMenuProperties) {
  return (
    <nav aria-label="Main">
      <ul className="plain-list">
        {PAGES.map(({ to, Icon, label }) => (
          <li key={to}>
            <Link
              to={to}
              aria-current={page?.to === to ? 'page' : undefined}
              className={styles['menuLink']}
              onClick={close}
              onMouseEnter={warm(to)}
              onFocus={warm(to)}
            >
              <Icon aria-hidden />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
