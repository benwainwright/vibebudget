import type { ScheduledPayment } from '@budget/core';
import { useState } from 'react';
import { Button } from 'antd';
import { CheckCircleOutlined } from '@ant-design/icons';
import { formatDate } from '../../lib/format.ts';
import { SlideIn } from '../SlideIn/SlideIn.tsx';
import { Settle } from './Settle/Settle.tsx';

export function OverduePayment({ payment }: { payment: ScheduledPayment }) {
  const [open, setOpen] = useState(false);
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
      <SlideIn
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        title={`Overdue: ${payment.name}`}
      >
        <Settle
          payment={payment}
          onDone={() => {
            setOpen(false);
          }}
        />
      </SlideIn>
    </>
  );
}
