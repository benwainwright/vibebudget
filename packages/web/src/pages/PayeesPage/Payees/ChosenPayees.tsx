import { EditOutlined, MergeCellsOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { SelectionBar } from '#src/components/core/SelectionBar/SelectionBar.tsx';
import { isOnlyRenaming, mergeWords } from '#src/pages/PayeesPage/MergeForm/merge-words.ts';
import type { PayeeList } from './usePayeeList.ts';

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
        icon={isOnlyRenaming(chosen) ? <EditOutlined aria-hidden /> : <MergeCellsOutlined aria-hidden />}
        onClick={() => {
          setMerging(chosen);
        }}
      >
        {mergeWords(chosen).action}
      </Button>
    </SelectionBar>
  );
}
