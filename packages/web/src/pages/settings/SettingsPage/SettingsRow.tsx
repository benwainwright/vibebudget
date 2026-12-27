import { RightOutlined } from '@ant-design/icons';
import { Typography } from 'antd';
import { Link } from 'react-router';
import { Muted } from '#src/components/core/Muted.tsx';
import type { useSettingsGroups } from '#src/pages/settings/useSettingsGroups.ts';
import styles from './SettingsPage.module.css';

interface SettingsRowProperties {
  readonly section: ReturnType<typeof useSettingsGroups>[number]['sections'][number];
}

export function SettingsRow({ section }: SettingsRowProperties) {
  return (
    <Link to={section.to} className={styles['settingsRow']}>
      {section.icon}
      <span className={styles['settingsRowText']}>
        <Typography.Text strong>{section.label}</Typography.Text>
        <Muted small>{section.about}</Muted>
      </span>
      <RightOutlined aria-hidden />
    </Link>
  );
}
