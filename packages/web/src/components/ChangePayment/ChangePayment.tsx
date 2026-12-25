import { ChangePanel } from './ChangePanel/ChangePanel.tsx';
import { EditOutlined } from '@ant-design/icons';
import type { ExpectedPayment } from '@budget/core';
import type { ReactNode } from 'react';
import { Button } from 'antd';
import { formatDate } from '../../lib/format.ts';

import { useChangePayment } from './useChangePayment.ts';

export interface ChangePaymentProperties {
  readonly payment: ExpectedPayment;
  readonly icon?: ReactNode;
}

export function ChangePayment({ payment, icon = <EditOutlined aria-hidden /> }: ChangePaymentProperties) {
  const { open, setOpen } = useChangePayment();
  return (
    <>
      <Button
        type="text"
        className="row-action"
        icon={icon}
        title="Change just this payment"
        aria-label={`Change ${payment.name}, due ${formatDate(payment.date)}`}
        onClick={() => {
          setOpen(true);
        }}
      />
      <ChangePanel open={open} setOpen={setOpen} payment={payment} />
    </>
  );
}
