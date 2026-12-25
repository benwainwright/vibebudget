import { hasText } from '@budget/core';
import { Button, Flex, Typography } from 'antd';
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
      <Flex gap={8} justify="end">
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="primary" htmlType="submit">
          {kind === 'income' ? 'Save income' : 'Save payment'}
        </Button>
      </Flex>
    </>
  );
}
