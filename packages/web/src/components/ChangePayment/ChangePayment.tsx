import { EditOutlined } from '@ant-design/icons';
import type { ExpectedPayment } from '@budget/core';
import { type ReactNode, useState } from 'react';
import { Button } from 'antd';
import { formatDate } from '../../lib/format.ts';
import { SlideIn } from '../SlideIn/SlideIn.tsx';
import { ChangeForm } from './ChangeForm/ChangeForm.tsx';

export function ChangePayment({ payment, icon = <EditOutlined aria-hidden /> }: { payment: ExpectedPayment; icon?: ReactNode }) {
  const [open, setOpen] = useState(false);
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
      <SlideIn
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        title={`Change ${payment.name}`}
      >
        <ChangeForm
          payment={payment}
          onDone={() => {
            setOpen(false);
          }}
        />
      </SlideIn>
    </>
  );
}
