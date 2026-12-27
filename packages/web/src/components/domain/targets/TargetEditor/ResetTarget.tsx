import styles from './TargetEditor.module.css';
import { Flex, Button } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { describeTarget } from '#src/lib/describe-target.ts';
import { formatMonth } from '@budget/core';
import type { useTargetEditor } from './useTargetEditor.ts';
import type { Properties } from './types.ts';

type ResetTargetProperties = Readonly<
  Pick<ReturnType<typeof useTargetEditor>, 'setOpened'> &
    Pick<Properties, 'before' | 'onReset' | 'month'>
>;

export function ResetTarget({ setOpened, before, onReset, month }: ResetTargetProperties) {
  return (
    before && (
      <Flex vertical gap={8} align="flex-start" className={styles['targetAction']}>
        <Button
          onClick={() => {
            setOpened(false);
            onReset(before);
          }}
        >
          Reset to earlier target
        </Button>
        <Muted small>
          Goes back to {describeTarget(before)}, as it was before you changed it in{' '}
          {formatMonth(month)}.
        </Muted>
      </Flex>
    )
  );
}
