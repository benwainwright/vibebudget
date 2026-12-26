import { Button } from 'antd';
import { FormButtons } from '#src/components/FormButtons/FormButtons.tsx';
import type { TargetFormProperties } from './TargetForm.tsx';

type TargetButtonsProperties = Readonly<Pick<TargetFormProperties, 'onDelete' | 'onCancel'>>;

export function TargetButtons({ onDelete, onCancel }: TargetButtonsProperties) {
  return (
    <FormButtons
      save="Save target"
      onCancel={onCancel}
      extra={
        onDelete && (
          <Button danger onClick={onDelete}>
            Delete
          </Button>
        )
      }
    />
  );
}
