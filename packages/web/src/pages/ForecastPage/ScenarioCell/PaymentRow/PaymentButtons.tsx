import { type Frequency, formatMonth } from '@budget/core';
import { Button } from 'antd';
import { EditOutlined, DeleteOutlined } from '@ant-design/icons';
import type { PaymentRowProperties } from './PaymentRow.tsx';

interface PaymentButtonsProperties extends Pick<PaymentRowProperties, 'onEdit' | 'month' | 'onRemove'> {
  readonly kind: 'real' | 'stopping' | 'stopped' | 'own';
  readonly isPast: boolean;
  readonly name: string;
  readonly frequency: Frequency;
}

export function PaymentButtons({ onEdit, month, onRemove, kind, isPast, name, frequency }: PaymentButtonsProperties) {
  return (
    (kind === 'own' || kind === 'real') &&
    !isPast && (
      <>
        <Button type="text" icon={<EditOutlined aria-hidden />} aria-label={`Edit ${name}`} title="Edit" onClick={onEdit} />
        <Button
          type="text"
          icon={<DeleteOutlined aria-hidden />}
          aria-label={`Delete ${name}`}
          title={kind === 'own' || frequency === 'once' ? 'Delete' : `Delete from ${formatMonth(month)} on`}
          onClick={onRemove}
        />
      </>
    )
  );
}
