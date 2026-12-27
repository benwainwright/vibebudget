import { MergeCellsOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { SelectionBar } from '#src/components/SelectionBar/SelectionBar.tsx';
import type { PayeeList } from './usePayeeList.ts';

const FEWEST_TO_MERGE = 2;

type ChosenPayeesProperties = Readonly<Pick<PayeeList, 'chosen' | 'setMerging' | 'setSelected'>>;

export function ChosenPayees({ chosen, setMerging, setSelected }: ChosenPayeesProperties) {
  return (
    <SelectionBar
      label="Chosen payees"
      count={chosen.length}
      onClear={() => {
        setSelected([]);
      }}
    >
      <Button
        type="primary"
        icon={<MergeCellsOutlined aria-hidden />}
        disabled={chosen.length < FEWEST_TO_MERGE}
        title={chosen.length < FEWEST_TO_MERGE ? 'Choose another payee to merge it with' : undefined}
        onClick={() => {
          setMerging(chosen);
        }}
      >
        Merge
      </Button>
    </SelectionBar>
  );
}
