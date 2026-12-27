import { NARROWEST } from './column-widths.ts';
import { tip } from '#src/lib/tip.ts';
import { valueFor } from '@budget/core';
import { PlainButton } from '#src/components/core/PlainButton.tsx';
import { COLUMN_LABELS } from './columns.ts';
import styles from './ColumnHandle.module.css';
import { useColumnHandle, type ColumnHandleInput } from './useColumnHandle.ts';

interface ColumnHandleProperties extends ColumnHandleInput {
  readonly isFirst: boolean;
}

export function ColumnHandle({ isFirst, ...properties }: Readonly<ColumnHandleProperties>) {
  const { width, ...handlers } = useColumnHandle(properties);
  const label = valueFor(COLUMN_LABELS, properties.before).toLowerCase();
  return (
    <PlainButton
      className={styles['handle']}
      aria-label={`Resize ${label}`}
      role="slider"
      tabIndex={isFirst ? 0 : -1}
      aria-valuemin={NARROWEST}
      aria-valuemax={innerWidth}
      aria-valuenow={width}
      aria-valuetext={`${String(width)} pixels wide`}
      {...tip(
        'Drag to resize, or use the left and right arrow keys. Up and down go to the other columns.',
      )}
      {...handlers}
    />
  );
}
