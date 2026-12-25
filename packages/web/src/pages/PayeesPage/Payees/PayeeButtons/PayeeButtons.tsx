import type { usePayeeList } from '../usePayeeList.ts';
import { Button } from 'antd';
import { SearchOutlined, MergeCellsOutlined } from '@ant-design/icons';

interface PayeeButtonsProperties {
  readonly similar: ReturnType<typeof usePayeeList>['similar'];
  readonly checking: ReturnType<typeof usePayeeList>['checking'];
  readonly setChecking: ReturnType<typeof usePayeeList>['setChecking'];
  readonly chosen: ReturnType<typeof usePayeeList>['chosen'];
  readonly setMerging: ReturnType<typeof usePayeeList>['setMerging'];
}

export function PayeeButtons({ similar, checking, setChecking, chosen, setMerging }: PayeeButtonsProperties) {
  return (
    <>
      <Button
        icon={<SearchOutlined aria-hidden />}
        loading={similar.isFetching}
        onClick={() => {
          checking ? void similar.refetch() : setChecking(true);
        }}
      >
        Check for duplicates
      </Button>
      <Button
        type="primary"
        icon={<MergeCellsOutlined aria-hidden />}
        disabled={chosen.length < 2}
        onClick={() => {
          setMerging(chosen);
        }}
      >
        Merge {chosen.length > 1 ? `${String(chosen.length)} payees` : 'payees'}
      </Button>
    </>
  );
}
