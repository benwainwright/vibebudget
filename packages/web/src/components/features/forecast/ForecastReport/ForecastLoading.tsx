import { Flex } from 'antd';
import { Loading } from '#src/components/core/Loading.tsx';
import { WorkingOut } from './WorkingOut.tsx';

const SUMMARY_ROWS = 2;
const DETAIL_ROWS = 8;

export function ForecastLoading() {
  return (
    <Flex vertical gap={16}>
      <WorkingOut />
      <Loading rows={SUMMARY_ROWS} />
      <Loading rows={DETAIL_ROWS} />
    </Flex>
  );
}
