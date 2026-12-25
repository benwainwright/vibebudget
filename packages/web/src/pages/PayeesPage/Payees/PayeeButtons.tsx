import { MergeCellsOutlined, SearchOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import type { PayeeList } from './usePayeeList.ts';

const FEWEST_TO_MERGE = 2;

type PayeeButtonsProperties = Readonly<Pick<PayeeList, 'similar' | 'check' | 'chosen' | 'setMerging'>>;

export function PayeeButtons({ similar, check, chosen, setMerging }: PayeeButtonsProperties) {
  const canMerge = chosen.length >= FEWEST_TO_MERGE;
  return (
    <>
      <Button icon={<SearchOutlined aria-hidden />} loading={similar.isFetching} onClick={check}>
        Check for duplicates
      </Button>
      <Button
        type="primary"
        icon={<MergeCellsOutlined aria-hidden />}
        disabled={!canMerge}
        onClick={() => {
          setMerging(chosen);
        }}
      >
        Merge {canMerge ? `${String(chosen.length)} payees` : 'payees'}
      </Button>
    </>
  );
}
