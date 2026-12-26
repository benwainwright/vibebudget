import styles from './SettingsPage.module.css';
import { Flex, Card, Typography } from 'antd';
import { PageHeader } from '#src/components/PageHeader/PageHeader.tsx';
import { Muted } from '#src/components/Muted.tsx';
import { ReadOutlined, RightOutlined } from '@ant-design/icons';
import { SettingsRow } from './SettingsRow.tsx';
import { useSettingsPage } from './useSettingsPage.ts';

export function SettingsPage() {
  const { own, forAdmins } = useSettingsPage();
  return (
    <Flex vertical gap={16} style={{ maxWidth: 720 }}>
      <PageHeader title="Settings" />
      <Card styles={{ body: { padding: 0 } }}>
        <nav aria-label="Settings">
          {own.map((section) => (
            <SettingsRow key={section.to} section={section} />
          ))}
          <a href="/guide.html" className={styles['settingsRow']}>
            <ReadOutlined aria-hidden />
            <span className={styles['settingsRowText']}>
              <Typography.Text strong>Getting started guide</Typography.Text>
              <Muted small>How to set up your budget and use it well</Muted>
            </span>
            <RightOutlined aria-hidden />
          </a>
          {forAdmins.map((section) => (
            <SettingsRow key={section.to} section={section} />
          ))}
        </nav>
      </Card>
    </Flex>
  );
}
