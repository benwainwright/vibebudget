import { valueFor } from '@budget/core';
import { PlainButton } from '#src/components/PlainButton.tsx';
import { COLUMN_LABELS } from './columns.ts';
import styles from './ColumnHandle.module.css';
import { useColumnHandle, type ColumnHandleInput } from './useColumnHandle.ts';

export function ColumnHandle(properties: Readonly<ColumnHandleInput>) {
  const handlers = useColumnHandle(properties);
  const label = valueFor(COLUMN_LABELS, properties.before).toLowerCase();
  return (
    <PlainButton
      className={styles['handle']}
      aria-label={`Resize ${label}`}
      title="Drag to resize, or use the left and right arrow keys"
      {...handlers}
    />
  );
}
