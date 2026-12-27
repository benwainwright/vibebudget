import type { Change } from './ScenarioCell/ScenarioCell.tsx';
import {
  type EditedPayment,
  ScenarioPaymentForm,
} from './ScenarioPaymentForm/ScenarioPaymentForm.tsx';
import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { savePayment, valueFor } from '@budget/core';

const WHAT: Record<EditedPayment['kind'], string> = {
  income: 'income',
  'one-off': 'one-off payment',
  recurring: 'scheduled payment',
};

const titleOf = ({ kind, payment, replaces }: EditedPayment) =>
  replaces === null && payment.name === '' ? `Add ${valueFor(WHAT, kind)}` : `Edit ${payment.name}`;

interface PaymentPanelProperties extends Change {
  readonly edited: EditedPayment | null;
  readonly onClose: () => void;
}

export function PaymentPanel({ edited, base, overlay, onChange, onClose }: PaymentPanelProperties) {
  return (
    <SlideIn open={edited !== null} title={edited && titleOf(edited)} onClose={onClose}>
      {edited && (
        <ScenarioPaymentForm
          key={edited.payment.id}
          edited={edited}
          today={base.today}
          onCancel={onClose}
          onSave={(payment) => {
            onClose();
            onChange(
              savePayment({ overlay, payment, replaces: edited.replaces, month: edited.month }),
            );
          }}
        />
      )}
    </SlideIn>
  );
}
