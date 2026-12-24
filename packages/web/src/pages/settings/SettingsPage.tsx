import { RightOutlined } from '@ant-design/icons';
import { Card, Flex, Typography } from 'antd';
import { Link } from 'react-router';
import { Muted, PageHeader } from '../../ui.tsx';
import { SETTINGS } from './sections.tsx';

/** Everything you set up once in a while, each on a page of its own. */
export function SettingsPage() {
  return (
    <Flex vertical gap={16} style={{ maxWidth: 720 }}>
      <PageHeader title="Settings" />
      <Card styles={{ body: { padding: 0 } }}>
        <nav aria-label="Settings">
          {SETTINGS.map((section) => (
            <Link key={section.to} to={section.to} className="settings-row">
              {section.icon}
              <span className="settings-row-text">
                <Typography.Text strong>{section.label}</Typography.Text>
                <Muted small>{section.about}</Muted>
              </span>
              <RightOutlined aria-hidden />
            </Link>
          ))}
        </nav>
      </Card>
    </Flex>
  );
}
