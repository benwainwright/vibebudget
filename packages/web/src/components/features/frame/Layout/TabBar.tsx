import styles from './Layout.module.css';
import { Link } from 'react-router';
import { MoreTab } from './MoreTab.tsx';
import { PAGES, TABS } from './menu-pages.ts';
import type { useLayout } from './useLayout.ts';

type TabBarProperties = Readonly<Pick<ReturnType<typeof useLayout>, 'close' | 'opened' | 'page' | 'setOpened'>>;

export function TabBar({ close, opened, page, setOpened }: TabBarProperties) {
  return (
    <nav aria-label="Tabs" className={styles['tabBar']}>
      {PAGES.filter((item) => TABS.has(item.to)).map(({ to, Icon, label }) => (
        <Link
          key={to}
          to={to}
          onClick={close}
          aria-current={!opened && page?.to === to ? 'page' : undefined}
          className={styles['tabBarItem']}
        >
          <Icon aria-hidden />
          <span>{label}</span>
        </Link>
      ))}
      <MoreTab opened={opened} page={page} setOpened={setOpened} />
    </nav>
  );
}
