import { Flex, Typography } from 'antd';
import { CheckCircleTwoTone } from '@ant-design/icons';

export function AllGood({ children }: { children: string }) {
  return (
    <Flex gap={8} align="center">
      <CheckCircleTwoTone aria-hidden twoToneColor="#52c41a" />
      <Typography.Text>{children}</Typography.Text>
    </Flex>
  );
}
