import type { KeptChange } from '@budget/core';
import { Flex, Typography } from 'antd';
import { Notice } from '#src/components/core/Notice.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { timeOrDay } from '#src/lib/format.ts';
import { TroubleButtons } from './TroubleButtons.tsx';
import styles from './KeptChanges.module.css';

interface KeptItemProperties {
  readonly change: KeptChange;
}

export function KeptItem({ change }: KeptItemProperties) {
  const { label, at, trouble } = change;
  return (
    <li className={styles['item']}>
      <Flex vertical gap={8}>
        <Flex vertical>
          <Typography.Text strong>{label}</Typography.Text>
          <Muted small>
            {trouble ? 'Not saved' : 'Waiting to be saved'} · made {timeOrDay(at)}
          </Muted>
        </Flex>
        {trouble && (
          <>
            <Notice kind="news" type="warning" title={trouble.message} />
            <TroubleButtons id={change.id} isClash={trouble.isClash} />
          </>
        )}
      </Flex>
    </li>
  );
}
