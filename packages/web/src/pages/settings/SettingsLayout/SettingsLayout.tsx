import { LeftOutlined } from '@ant-design/icons';
import { Link, Outlet } from 'react-router';
import styles from './SettingsLayout.module.css';
import { SettingsNav } from './SettingsNav.tsx';
import { useSettingsLayout } from './useSettingsLayout.ts';

export function SettingsLayout() {
  const { groups, isNarrow } = useSettingsLayout();
  return (
    <div className={isNarrow ? styles['stacked'] : styles['beside']}>
      {isNarrow ? (
        <Link to="/settings">
          <LeftOutlined aria-hidden /> Settings
        </Link>
      ) : (
        <SettingsNav groups={groups} />
      )}
      <div className={styles['page']}>
        <Outlet />
      </div>
    </div>
  );
}
