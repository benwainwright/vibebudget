import { useSettingsSections } from '../useSettingsSections.ts';
import { Grid, Flex } from 'antd';
import { Link, NavLink, Outlet } from 'react-router';
import { LeftOutlined } from '@ant-design/icons';

export function SettingsLayout() {
  const sections = useSettingsSections();
  const isNarrow = Grid.useBreakpoint().md === false;
  return (
    <Flex vertical gap={16}>
      {isNarrow ? (
        <Link to="/settings">
          <LeftOutlined aria-hidden /> Settings
        </Link>
      ) : (
        <nav aria-label="Settings" className="settings-tabs">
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
