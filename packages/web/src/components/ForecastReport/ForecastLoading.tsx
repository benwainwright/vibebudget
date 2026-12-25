import { Flex, Skeleton } from 'antd';
import { WorkingOut } from './WorkingOut.tsx';

const SUMMARY = { rows: 2 };
const DETAILS = { rows: 8 };

export function ForecastLoading() {
  return (
    <Flex vertical gap={16}>
      <WorkingOut />
      <Skeleton active paragraph={SUMMARY} />
      <Skeleton active paragraph={DETAILS} />
    </Flex>
  );
}
