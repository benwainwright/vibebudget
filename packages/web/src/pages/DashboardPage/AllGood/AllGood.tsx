import { Flex, Typography } from 'antd';
import { CheckCircleTwoTone } from '@ant-design/icons';

interface AllGoodProperties {
  readonly children: string;
}

export function AllGood({ children }: AllGoodProperties) {
  return (
    <Flex gap={8} align="center">
      <CheckCircleTwoTone aria-hidden twoToneColor="#52c41a" />
      <Typography.Text>{children}</Typography.Text>
    </Flex>
  );
}
