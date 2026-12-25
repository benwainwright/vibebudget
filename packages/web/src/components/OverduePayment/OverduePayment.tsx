import { SettlePanel } from './SettlePanel/SettlePanel.tsx';
import type { ScheduledPayment } from '@budget/core';

import { Button } from 'antd';
import { CheckCircleOutlined } from '@ant-design/icons';
import { formatDate } from '../../lib/format.ts';

import { useOverduePayment } from './useOverduePayment.ts';

export interface OverduePaymentProperties {
  readonly payment: ScheduledPayment;
}

export function OverduePayment({ payment }: OverduePaymentProperties) {
  const { open, setOpen } = useOverduePayment();
  return (
    <>
      <Button
        type="text"
        className="row-action"
        icon={<CheckCircleOutlined aria-hidden />}
        title="Match or dismiss"
        aria-label={`Match or dismiss ${payment.name}, due ${formatDate(payment.date)}`}
        onClick={() => {
          setOpen(true);
        }}
      />
      <SettlePanel open={open} setOpen={setOpen} payment={payment} />
    </>
  );
}
