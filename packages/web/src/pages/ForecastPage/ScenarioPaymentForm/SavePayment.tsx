import { hasText } from '@budget/core';
import { Typography } from 'antd';
import { FormButtons } from '#src/components/FormButtons/FormButtons.tsx';
import type { ScenarioPaymentFormProperties } from './ScenarioPaymentForm.tsx';
import type { useScenarioPaymentForm } from './useScenarioPaymentForm.ts';

type SavePaymentProperties = Readonly<
  Pick<ReturnType<typeof useScenarioPaymentForm>, 'kind' | 'problem'> & Pick<ScenarioPaymentFormProperties, 'onCancel'>
>;

export function SavePayment({ kind, problem, onCancel }: SavePaymentProperties) {
  return (
    <>
      {hasText(problem) && (
        <Typography.Text type="danger" style={{ fontSize: 12 }}>
          {problem}
        </Typography.Text>
      )}
      <FormButtons save={kind === 'income' ? 'Save income' : 'Save payment'} onCancel={onCancel} />
    </>
  );
}
