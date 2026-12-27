import styles from './Layout.module.css';
import { EllipsisOutlined } from '@ant-design/icons';
import { TABS } from './menu-pages.tsx';
import type { useLayout } from './useLayout.ts';

type MoreTabProperties = Readonly<
  Pick<ReturnType<typeof useLayout>, 'opened' | 'page' | 'setOpened'>
>;

export function MoreTab({ opened, page, setOpened }: MoreTabProperties) {
  return (
    <button
      type="button"
      className={styles['tabBarItem']}
      aria-expanded={opened}
      aria-current={opened || (page !== undefined && !TABS.has(page.to)) ? 'page' : undefined}
      onClick={() => {
        setOpened(!opened);
      }}
    >
      <EllipsisOutlined aria-hidden />
      <span>More</span>
    </button>
  );
}
