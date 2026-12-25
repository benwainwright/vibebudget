import { CheckCircleTwoTone } from '@ant-design/icons';
import { Button, Flex, Typography } from 'antd';

interface CoveredProperties {
  readonly name: string;
  readonly fromBudget: boolean;
  readonly onClose: () => void;
}

export function Covered({ name, fromBudget, onClose }: CoveredProperties) {
  return (
    <Flex vertical gap={12} align="start">
      <Flex gap={8} align="center">
        <CheckCircleTwoTone aria-hidden twoToneColor="#52c41a" />
        <Typography.Text>{name} has what it needs.</Typography.Text>
      </Flex>
      <Button type="primary" onClick={onClose}>
        {fromBudget ? 'Back to Budget' : 'Back to Home'}
      </Button>
    </Flex>
  );
}
