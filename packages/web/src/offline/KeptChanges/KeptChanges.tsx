import type { KeptChange } from '@budget/core';
import { Button, Flex, Typography } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { reconnectNow } from '#src/offline/connection.ts';
import { KeptItem } from './KeptItem.tsx';
import styles from './KeptChanges.module.css';

interface KeptChangesProperties {
  readonly kept: readonly KeptChange[];
  readonly isOnline: boolean;
  readonly isSending: boolean;
}

export function KeptChanges({ kept, isOnline, isSending }: KeptChangesProperties) {
  return (
    <Flex vertical gap={16}>
      {!isOnline && (
        <>
          <Typography.Text>
            You can still look around and make most changes. They’re kept on this device and saved
            once you’re back online.
          </Typography.Text>
          <Muted>
            Syncing with Monzo, moving money between pots, accounts, imports and anything that
            changes a lot at once need a connection.
          </Muted>
          <Button onClick={reconnectNow} loading={isSending} style={{ alignSelf: 'flex-start' }}>
            Try to connect now
          </Button>
        </>
      )}
      {kept.length === 0 ? (
        <Muted>{isOnline ? 'Everything is saved.' : 'Nothing is waiting to be saved.'}</Muted>
      ) : (
        <ul className={styles['list']} aria-label="Changes waiting to be saved">
          {kept.map((change) => (
            <KeptItem key={change.id} change={change} />
          ))}
        </ul>
      )}
    </Flex>
  );
}
