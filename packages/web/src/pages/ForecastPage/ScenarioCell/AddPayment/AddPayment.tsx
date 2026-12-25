import { Flex, Button } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import type { useScenarioCell } from '../useScenarioCell.ts';

type AddPaymentProperties = Readonly<Pick<ReturnType<typeof useScenarioCell>, 'add'>>;

export function AddPayment({ add }: AddPaymentProperties) {
  return (
    <Flex gap={8} wrap>
      <Button
        icon={<PlusOutlined aria-hidden />}
        onClick={() => {
          add('recurring');
        }}
      >
        Recurring payment
      </Button>
      <Button
        icon={<PlusOutlined aria-hidden />}
        onClick={() => {
          add('one-off');
        }}
      >
        One-off payment
      </Button>
    </Flex>
  );
}
