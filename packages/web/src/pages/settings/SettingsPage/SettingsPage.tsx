import styles from './SettingsPage.module.css';
import { Flex, Card, Typography } from 'antd';
import { PageHeader } from '#src/components/PageHeader.tsx';
import { Link } from 'react-router';
import { Muted } from '#src/components/Muted.tsx';
import { ReadOutlined, RightOutlined } from '@ant-design/icons';
import { useSettingsPage } from './useSettingsPage.ts';

export function SettingsPage() {
  const { sections } = useSettingsPage();
  return (
    <Flex vertical gap={16} style={{ maxWidth: 720 }}>
      <PageHeader title="Settings" />
      <Card styles={{ body: { padding: 0 } }}>
        <nav aria-label="Settings">
          {sections.map((section) => (
            <Link key={section.to} to={section.to} className={styles['settingsRow']}>
              {section.icon}
              <span className={styles['settingsRowText']}>
                <Typography.Text strong>{section.label}</Typography.Text>
                <Muted small>{section.about}</Muted>
              </span>
              <RightOutlined aria-hidden />
            </Link>
          ))}
          <a href="/guide.html" className={styles['settingsRow']}>
            <ReadOutlined aria-hidden />
            <span className={styles['settingsRowText']}>
              <Typography.Text strong>Getting started guide</Typography.Text>
              <Muted small>How to set up your budget and use it well</Muted>
            </span>
            <RightOutlined aria-hidden />
          </a>
        </nav>
      </Card>
    </Flex>
  );
}
