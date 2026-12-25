import { Flex, Spin } from 'antd';

export function Loading() {
  return (
    <Flex justify="center">
      <Spin size="small" />
    </Flex>
  );
}
