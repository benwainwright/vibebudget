import { Button } from 'antd';
import { FormButtons } from '#src/components/FormButtons/FormButtons.tsx';
import type { Properties } from './types.ts';
import type { useSplitEditor } from './useSplitEditor.ts';

type SplitButtonsProperties = Readonly<
  Pick<ReturnType<typeof useSplitEditor>, 'isValid'> & Pick<Properties, 'transaction' | 'onSave' | 'onCancel'>
>;

export function SplitButtons({ isValid, transaction, onSave, onCancel }: SplitButtonsProperties) {
  return (
    <FormButtons
      save="Save split"
      onCancel={onCancel}
      isDisabled={!isValid}
      extra={
        transaction.splits.length > 0 && (
          <Button
            type="text"
            onClick={() => {
              onSave([]);
            }}
          >
            Undo split
          </Button>
        )
      }
    />
  );
}
