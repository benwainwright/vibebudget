import { CheckCircleTwoTone } from '@ant-design/icons';
import { Button, Flex, Typography } from 'antd';
import { useWayBack } from './useWayBack.ts';

interface AllDoneProperties {
  readonly children: string;
  readonly onClose: () => void;
}

export function AllDone({ children, onClose }: AllDoneProperties) {
  const wayBack = useWayBack();
  return (
    <Flex vertical gap={16} align="start">
      <Flex gap={8} align="center">
        <CheckCircleTwoTone aria-hidden twoToneColor="#52c41a" />
        <Typography.Text>{children}</Typography.Text>
      </Flex>
      <Button type="primary" onClick={onClose}>
        {wayBack}
      </Button>
    </Flex>
  );
}
