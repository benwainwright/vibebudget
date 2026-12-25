import type { PayeeList } from './usePayeeList.ts';
import { SlideIn } from '../../../components/SlideIn/SlideIn.tsx';
import { MergeForm } from '../MergeForm/MergeForm.tsx';

type MergePanelProperties = Readonly<Pick<PayeeList, 'merging' | 'setMerging' | 'setSelected'>>;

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
