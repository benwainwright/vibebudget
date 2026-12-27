import { hasText } from '@budget/core';
import { MessageOutlined, RetweetOutlined, TagOutlined } from '@ant-design/icons';
import { Muted } from '#src/components/core/Muted.tsx';
import type { PayeeCellProperties } from './PayeeCell.tsx';

export function PayeeHints({ transaction, context }: PayeeCellProperties) {
  const { recurringId, tags, note } = transaction;
  const hints = [
    {
      Icon: RetweetOutlined,
      text: hasText(recurringId)
        ? `Scheduled: ${context.scheduleName.get(recurringId) ?? 'Recurring'}`
        : '',
    },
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
