import { hasText } from '@budget/core';
import { ClockCircleOutlined, MessageOutlined, RetweetOutlined, TagOutlined } from '@ant-design/icons';
import { Muted } from '#src/components/core/Muted.tsx';
import type { PayeeCellProperties } from './PayeeCell.tsx';

export function PayeeHints({ transaction, context }: PayeeCellProperties) {
  const { recurringId, tags, note, pending } = transaction;
  const hints = [
    { Icon: ClockCircleOutlined, text: pending === true ? 'Pending' : '' },
    { Icon: RetweetOutlined, text: hasText(recurringId) ? `Scheduled payment: ${context.scheduleName.get(recurringId) ?? 'unknown'}` : '' },
    { Icon: TagOutlined, text: tags.length > 0 ? `Tagged ${tags.join(', ')}` : '' },
    { Icon: MessageOutlined, text: note === '' ? '' : `Note: ${note}` },
  ];
  return hints
    .filter(({ text }) => text !== '')
    .map(({ Icon, text }) => (
      <Muted small key={text}>
        <Icon aria-label={text} />
      </Muted>
    ));
}
