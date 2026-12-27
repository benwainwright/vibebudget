import { nameTip } from '#src/lib/tip.ts';
import { type Frequency, formatMonth } from '@budget/core';
import { Button } from 'antd';
import { EditOutlined } from '@ant-design/icons';
import { DeleteButton } from '#src/components/core/DeleteButton/DeleteButton.tsx';
import type { PaymentRowProperties } from './PaymentRow.tsx';

interface PaymentButtonsProperties extends Pick<
  PaymentRowProperties,
  'onEdit' | 'month' | 'onRemove'
> {
  readonly kind: 'real' | 'stopping' | 'stopped' | 'own';
  readonly isPast: boolean;
  readonly name: string;
  readonly frequency: Frequency;
}

export function PaymentButtons({
  onEdit,
  month,
  onRemove,
  kind,
  isPast,
  name,
  frequency,
}: PaymentButtonsProperties) {
  return (
    (kind === 'own' || kind === 'real') &&
    !isPast && (
      <>
        <Button
          type="text"
          icon={<EditOutlined aria-hidden />}
          {...nameTip(`Edit ${name}`)}
          onClick={onEdit}
        />
        <DeleteButton
          label={`Delete ${name}`}
          warning={
            kind === 'own' || frequency === 'once'
              ? `Delete ${name} from this scenario?`
              : `Delete ${name} from this scenario, from ${formatMonth(month)} on?`
          }
          onConfirm={onRemove}
        />
      </>
    )
  );
}
