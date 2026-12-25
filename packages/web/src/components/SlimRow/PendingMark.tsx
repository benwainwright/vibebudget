import { ClockCircleOutlined } from '@ant-design/icons';
import { Muted } from '#src/components/Muted.tsx';
import styles from './SlimRow.module.css';

export function PendingMark() {
  return (
    <Muted small>
      <span className={styles['pendingWord']}>Pending</span>
      <ClockCircleOutlined className={styles['pendingIcon']} title="Pending" aria-label="Pending" />
    </Muted>
  );
}
