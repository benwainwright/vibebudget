import { CheckCircleTwoTone } from '@ant-design/icons';
import { Button, Flex, Typography } from 'antd';

interface AllCategorisedProperties {
  readonly onClose: () => void;
}

export function AllCategorised({ onClose }: AllCategorisedProperties) {
  return (
    <Flex vertical gap={16} align="start">
      <Flex gap={8} align="center">
        <CheckCircleTwoTone aria-hidden twoToneColor="#52c41a" />
        <Typography.Text>Every transaction has a category.</Typography.Text>
      </Flex>
      <Button type="primary" onClick={onClose}>
        Back to Home
      </Button>
    </Flex>
  );
}
