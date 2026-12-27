import { ReadOutlined, RightOutlined } from '@ant-design/icons';
import { Typography } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import styles from './SettingsPage.module.css';

export function GuideRow() {
  return (
    <a href="/guide.html" className={styles['settingsRow']}>
      <ReadOutlined aria-hidden />
      <span className={styles['settingsRowText']}>
        <Typography.Text strong>Getting started guide</Typography.Text>
        <Muted small>How to set up your budget and use it well</Muted>
      </span>
      <RightOutlined aria-hidden />
    </a>
  );
}
