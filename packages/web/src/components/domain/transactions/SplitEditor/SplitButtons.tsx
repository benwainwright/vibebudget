import { Button } from 'antd';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import type { Part } from '#src/components/domain/transactions/SplitParts/parts.ts';
import type { Properties } from './types.ts';

type SplitButtonsProperties = Pick<Properties, 'transaction' | 'onSave' | 'onCancel'> & { readonly parts: readonly Part[] };

export function SplitButtons({ parts, transaction, onSave, onCancel }: SplitButtonsProperties) {
  return (
    <FormButtons
      save="Save"
      entered={[parts]}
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
