import { LeftOutlined } from '@ant-design/icons';
import { Flex, Grid } from 'antd';
import { Link, NavLink, Outlet } from 'react-router';
import { useSettingsSections } from './sections.tsx';

/** Around each settings page: links to the others, or on a phone, back to the list of them. */
export function SettingsLayout() {
  const sections = useSettingsSections();
  const narrow = Grid.useBreakpoint().md === false;
  return (
    <Flex vertical gap={16}>
      {narrow ? (
        <Link to="/settings">
          <LeftOutlined aria-hidden /> Settings
        </Link>
      ) : (
        <nav aria-label="Settings" className="settings-tabs">
          {sections.map((section) => (
            // Marks the one you're on with aria-current, which the styles go by.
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
