import { SearchOutlined } from '@ant-design/icons';
import { ConnectedButton } from '#src/components/core/ConnectedButton.tsx';
import type { PayeeList } from './usePayeeList.ts';

type PayeeButtonsProperties = Readonly<Pick<PayeeList, 'similar' | 'check'>>;

export function PayeeButtons({ similar, check }: PayeeButtonsProperties) {
  return (
    <ConnectedButton icon={<SearchOutlined aria-hidden />} loading={similar.isFetching} onClick={check}>
      Check for duplicates
    </ConnectedButton>
  );
}
