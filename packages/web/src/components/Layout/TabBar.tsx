import styles from './Layout.module.css';
import { Link } from 'react-router';
import { MoreTab } from './MoreTab.tsx';
import { PAGES, TABS } from './menu-pages.tsx';
import { TAB_BAR_HEIGHT } from './tab-bar-height.ts';
import type { useLayout } from './useLayout.ts';

type TabBarProperties = Readonly<Pick<ReturnType<typeof useLayout>, 'close' | 'opened' | 'page' | 'setOpened'>>;

export function TabBar({ close, opened, page, setOpened }: TabBarProperties) {
  return (
    <nav
      aria-label="Tabs"
      className={styles['tabBar']}
      style={{ height: `calc(${String(TAB_BAR_HEIGHT)}px + env(safe-area-inset-bottom))` }}
    >
      {PAGES.filter((item) => TABS.has(item.to)).map((item) => (
        <Link
          key={item.to}
          to={item.to}
          onClick={close}
          aria-current={!opened && page?.to === item.to ? 'page' : undefined}
          className={styles['tabBarItem']}
        >
          {item.icon}
          <span>{item.label}</span>
        </Link>
      ))}
      <MoreTab opened={opened} page={page} setOpened={setOpened} />
    </nav>
  );
}
