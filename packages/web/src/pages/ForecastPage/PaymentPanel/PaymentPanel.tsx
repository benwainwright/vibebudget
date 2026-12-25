import type { Change } from '../ScenarioCell/ScenarioCell.tsx';
import { type EditedPayment, ScenarioPaymentForm } from '../ScenarioPaymentForm/ScenarioPaymentForm.tsx';
import { SlideIn } from '../../../components/SlideIn/SlideIn.tsx';
import { savePayment } from '@budget/core';

interface PaymentPanelProperties extends Change {
  readonly edited: EditedPayment | null;
  readonly onClose: () => void;
}

export function PaymentPanel({ edited, base, overlay, onChange, onClose }: PaymentPanelProperties) {
  const isNew = edited && edited.payment.name === '' && edited.replaces === null;
  const what = edited?.kind === 'income' ? 'income' : edited?.kind === 'one-off' ? 'one-off payment' : 'recurring payment';
  return (
    <SlideIn open={edited !== null} title={isNew ? `Add ${what}` : `Change ${String(edited?.payment.name)}`} onClose={onClose}>
      {edited && (
        <ScenarioPaymentForm
          key={edited.payment.id}
          edited={edited}
          today={base.today}
          onCancel={onClose}
          onSave={(payment) => {
            onClose();
            onChange(savePayment({ overlay, payment, replaces: edited.replaces, month: edited.month }));
          }}
        />
      )}
    </SlideIn>
  );
}
