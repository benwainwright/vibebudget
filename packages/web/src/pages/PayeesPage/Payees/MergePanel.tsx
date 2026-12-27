import type { PayeeList } from './usePayeeList.ts';
import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { mergeWords } from '#src/pages/PayeesPage/MergeForm/merge-words.ts';
import { MergeForm } from '#src/pages/PayeesPage/MergeForm/MergeForm.tsx';

type MergePanelProperties = Readonly<Pick<PayeeList, 'merging' | 'setMerging' | 'setSelected'>>;

export function MergePanel({ merging, setMerging, setSelected }: MergePanelProperties) {
  return (
    <SlideIn
      open={merging !== null}
      onClose={() => {
        setMerging(null);
      }}
      isWide
      title={mergeWords(merging ?? []).title}
    >
      {merging && (
        <MergeForm
          payees={merging}
          onCancel={() => {
            setMerging(null);
          }}
          onDone={() => {
            setMerging(null);
            setSelected([]);
          }}
        />
      )}
    </SlideIn>
  );
}
