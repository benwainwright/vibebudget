import styles from './SettingsLayout.module.css';
import { Flex } from 'antd';
import { Link, NavLink, Outlet } from 'react-router';
import { LeftOutlined } from '@ant-design/icons';
import { useSettingsLayout } from './useSettingsLayout.ts';

export function SettingsLayout() {
  const { sections, isNarrow } = useSettingsLayout();
  return (
    <Flex vertical gap={16}>
      {isNarrow ? (
        <Link to="/settings">
          <LeftOutlined aria-hidden /> Settings
        </Link>
      ) : (
        <nav aria-label="Settings" className={styles['settingsTabs']}>
          {sections.map((section) => (
            <NavLink key={section.to} to={section.to}>
              {section.label}
            </NavLink>
          ))}
        </nav>
      )}
      <Outlet />
    </Flex>
  );
}
