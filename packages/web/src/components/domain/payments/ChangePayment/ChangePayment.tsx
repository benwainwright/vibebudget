import { addTip } from '#src/lib/tip.ts';
import { ChangePanel } from './ChangePanel.tsx';
import { CalendarOutlined } from '@ant-design/icons';
import type { ExpectedPayment } from '@budget/core';
import { Button } from 'antd';
import { formatDate } from '#src/lib/format.ts';

import { useChangePayment } from './useChangePayment.ts';

export interface ChangePaymentProperties {
  readonly payment: ExpectedPayment;
}

export function ChangePayment({ payment }: ChangePaymentProperties) {
  const { open, setOpen } = useChangePayment();
  return (
    <>
      <Button
        type="text"
        className="row-action"
        icon={<CalendarOutlined aria-hidden />}
        {...addTip('Change just this payment')}
        aria-label={`Change ${payment.name}, due ${formatDate(payment.date)}`}
        onClick={() => {
          setOpen(true);
        }}
      />
      <ChangePanel open={open} setOpen={setOpen} payment={payment} />
    </>
  );
}
