import { Tag, Typography } from 'antd';
import type { HistoryEntry } from '../../../queries/useHistory.ts';
import { describe, TIME } from '../describe-entry.tsx';
import { Muted } from '../../../components/Muted/Muted.tsx';
import { DownOutlined, RightOutlined } from '@ant-design/icons';

export const STATUS = {
  running: <Tag color="processing">Running</Tag>,
  failed: <Tag color="warning">Didn’t finish</Tag>,
};

interface EntryProperties {
  readonly entry: HistoryEntry;
  readonly open: boolean;
  readonly onToggle: () => void;
}

export function Entry({ entry, open, onToggle }: EntryProperties) {
  const { icon, title, more, tag, details } = describe(entry);
  const row = (
    <>
      <span className="history-icon">{icon}</span>
      <span className="history-what">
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
        <button type="button" className="history-row" aria-expanded={open} onClick={onToggle}>
          {row}
        </button>
      ) : (
        <div className="history-row">{row}</div>
      )}
      {details && open && <div className="history-details">{details}</div>}
    </li>
  );
}
