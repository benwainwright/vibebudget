import { Button } from 'antd';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import type { Properties } from './types.ts';

type SplitButtonsProperties = Pick<Properties, 'transaction' | 'onSave' | 'onCancel'>;

export function SplitButtons({ transaction, onSave, onCancel }: SplitButtonsProperties) {
  return (
    <FormButtons
      save="Save"
      onCancel={onCancel}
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
