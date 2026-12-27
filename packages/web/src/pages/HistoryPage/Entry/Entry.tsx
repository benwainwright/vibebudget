import { hasContent } from '#src/lib/has-content.ts';
import { formatTime } from '#src/lib/format.ts';
import { hasText } from '@budget/core';
import styles from './Entry.module.css';
import { Typography } from 'antd';
import type { HistoryEntry } from '#src/queries/useHistory.ts';
import { describe } from '#src/pages/HistoryPage/describe-entry.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { DownOutlined, RightOutlined } from '@ant-design/icons';

interface EntryProperties {
  readonly entry: HistoryEntry;
  readonly open: boolean;
  readonly onToggle: () => void;
}

export function Entry({ entry, open, onToggle }: EntryProperties) {
  const { icon, title, more, tag, details } = describe(entry);
  const hasDetails = hasContent(details);
  const row = (
    <>
      <span className={styles['historyIcon']}>{icon}</span>
      <span className={styles['historyWhat']}>
        <Typography.Text strong={entry.kind === 'auto'}>{title}</Typography.Text>
        <Muted small>{[formatTime(entry.at), ...(hasText(more) ? [more] : [])].join('. ')}.</Muted>
      </span>
      {tag}
      {hasDetails && (open ? <DownOutlined aria-hidden /> : <RightOutlined aria-hidden />)}
    </>
  );
  return (
    <li>
      {hasDetails ? (
        <button
          type="button"
          className={styles['historyRow']}
          aria-expanded={open}
          onClick={onToggle}
        >
          {row}
        </button>
      ) : (
        <div className={styles['historyRow']}>{row}</div>
      )}
      {hasDetails && open && <div className={styles['historyDetails']}>{details}</div>}
    </li>
  );
}
