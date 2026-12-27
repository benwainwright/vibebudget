import { SearchOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import type { PayeeList } from './usePayeeList.ts';

type PayeeButtonsProperties = Readonly<Pick<PayeeList, 'similar' | 'check'>>;

export function PayeeButtons({ similar, check }: PayeeButtonsProperties) {
  return (
    <Button icon={<SearchOutlined aria-hidden />} loading={similar.isFetching} onClick={check}>
      Check for duplicates
    </Button>
  );
}
