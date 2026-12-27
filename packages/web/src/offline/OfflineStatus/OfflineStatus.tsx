import { CloudSyncOutlined, DisconnectOutlined, WarningOutlined } from '@ant-design/icons';
import { PlainButton } from '#src/components/core/PlainButton.tsx';
import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { KeptChanges } from '#src/offline/KeptChanges/KeptChanges.tsx';
import styles from './OfflineStatus.module.css';
import { useOfflineStatus } from './useOfflineStatus.ts';

export function OfflineStatus() {
  const { status, isOnline, isSending, kept, isOpen, open, close } = useOfflineStatus();
  const Waiting = isSending ? CloudSyncOutlined : DisconnectOutlined;
  const Icon = isOnline ? WarningOutlined : Waiting;
  return (
    <>
      <div role="status" aria-label="Connection" className={styles['place']}>
        {status && (
          <PlainButton className={styles['pill']} onClick={open}>
            <Icon aria-hidden />
            <span className={styles['words']}>
              <span className={styles['title']}>{status.title}</span>
              <span className={styles['detail']}>{status.detail}</span>
            </span>
          </PlainButton>
        )}
      </div>
      <SlideIn
        open={isOpen}
        onClose={close}
        title={isOnline ? 'Changes made offline' : 'You’re offline'}
      >
        <KeptChanges kept={kept} isOnline={isOnline} isSending={isSending} />
      </SlideIn>
    </>
  );
}
