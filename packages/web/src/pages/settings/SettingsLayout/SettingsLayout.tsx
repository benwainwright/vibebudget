import { BackLink } from '#src/components/core/BackLink.tsx';
import { Outlet } from 'react-router';
import styles from './SettingsLayout.module.css';
import { SettingsNav } from './SettingsNav.tsx';
import { useSettingsLayout } from './useSettingsLayout.ts';

export function SettingsLayout() {
  const { groups, isNarrow } = useSettingsLayout();
  return (
    <div className={isNarrow ? styles['stacked'] : styles['beside']}>
      {isNarrow ? <BackLink to="/settings">Settings</BackLink> : <SettingsNav groups={groups} />}
      <div className={styles['page']}>
        <Outlet />
      </div>
    </div>
  );
}
