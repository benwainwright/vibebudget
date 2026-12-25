import styles from './SettingsPage.module.css';
import { Flex, Card, Typography } from 'antd';
import { PageHeader } from '../../../components/PageHeader.tsx';
import { Link } from 'react-router';
import { Muted } from '../../../components/Muted.tsx';
import { RightOutlined } from '@ant-design/icons';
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
        </nav>
      </Card>
    </Flex>
  );
}
