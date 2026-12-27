import { DownOutlined, RightOutlined } from '@ant-design/icons';
import { formatDate } from '#src/lib/format.ts';
import { PlainButton } from '#src/components/core/PlainButton.tsx';
import type { TransfersRowProperties } from './TransfersRow.tsx';

interface ToggleTransfersProperties extends Pick<
  TransfersRowProperties,
  'date' | 'open' | 'onToggle'
> {
  readonly label: string;
}

export function ToggleTransfers({ date, open, onToggle, label }: ToggleTransfersProperties) {
  return (
    <PlainButton
      aria-expanded={open}
      aria-label={`${label} on ${formatDate(date)}`}
      onClick={onToggle}
    >
      {open ? <DownOutlined aria-hidden /> : <RightOutlined aria-hidden />} {label}
    </PlainButton>
  );
}
