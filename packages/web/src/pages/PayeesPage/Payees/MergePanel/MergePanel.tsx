import type { usePayeeList } from '../usePayeeList.ts';
import { SlideIn } from '../../../../components/SlideIn/SlideIn.tsx';
import { MergeForm } from '../../MergeForm/MergeForm.tsx';

interface MergePanelProperties {
  readonly merging: ReturnType<typeof usePayeeList>['merging'];
  readonly setMerging: ReturnType<typeof usePayeeList>['setMerging'];
  readonly setSelected: ReturnType<typeof usePayeeList>['setSelected'];
}

export function MergePanel({ merging, setMerging, setSelected }: MergePanelProperties) {
  return (
    <SlideIn
      open={merging !== null}
      onClose={() => {
        setMerging(null);
      }}
      title="Merge payees"
    >
      {merging && (
        <MergeForm
          payees={merging}
          onDone={() => {
            setMerging(null);
            setSelected([]);
          }}
        />
      )}
    </SlideIn>
  );
}
