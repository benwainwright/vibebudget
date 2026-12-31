import { Button } from 'antd';
import { ConfirmPanel } from '#src/components/core/ConfirmPanel/ConfirmPanel.tsx';
import type { PairPickerProperties, usePairPicker } from './usePairPicker.ts';

type DeleteTypedProperties = Readonly<
  Pick<PairPickerProperties, 'typed'> & Pick<ReturnType<typeof usePairPicker>, 'removeTyped' | 'isDeleting' | 'setIsDeleting'>
>;

export function DeleteTyped({ typed, removeTyped, isDeleting, setIsDeleting }: DeleteTypedProperties) {
  return (
    <>
      <Button
        danger
        onClick={() => {
          setIsDeleting(true);
        }}
      >
        Delete
      </Button>
      <ConfirmPanel
        open={isDeleting}
        title={`Delete ${typed.payee}?`}
        confirmText="Delete"
        danger
        onConfirm={removeTyped}
        onClose={() => {
          setIsDeleting(false);
        }}
      >
        You typed this in, so the bank’s own transaction still arrives as usual. This can’t be undone.
      </ConfirmPanel>
    </>
  );
}
