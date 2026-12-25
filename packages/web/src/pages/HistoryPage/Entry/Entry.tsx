import styles from './Entry.module.css';
import { Typography } from 'antd';
import type { HistoryEntry } from '#src/queries/useHistory.ts';
import { describe } from '#src/pages/HistoryPage/describe-entry.tsx';
import { Muted } from '#src/components/Muted.tsx';
import { DownOutlined, RightOutlined } from '@ant-design/icons';

const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

interface EntryProperties {
  readonly entry: HistoryEntry;
  readonly open: boolean;
  readonly onToggle: () => void;
}

export function Entry({ entry, open, onToggle }: EntryProperties) {
  const { icon, title, more, tag, details } = describe(entry);
  const row = (
    <>
      <span className={styles['historyIcon']}>{icon}</span>
      <span className={styles['historyWhat']}>
        <Typography.Text strong={entry.kind === 'auto'}>{title}</Typography.Text>
        <Muted small>{[TIME.format(new Date(entry.at)), ...(more ? [more] : [])].join('. ')}.</Muted>
      </span>
      {tag}
      {details && (open ? <DownOutlined aria-hidden /> : <RightOutlined aria-hidden />)}
    </>
  );
  return (
    <li>
      {details ? (
        <button type="button" className={styles['historyRow']} aria-expanded={open} onClick={onToggle}>
          {row}
        </button>
      ) : (
        <div className={styles['historyRow']}>{row}</div>
      )}
      {details && open && <div className={styles['historyDetails']}>{details}</div>}
    </li>
  );
}
