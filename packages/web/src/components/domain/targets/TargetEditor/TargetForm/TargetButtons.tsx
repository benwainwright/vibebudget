import { DeleteButton } from '#src/components/core/DeleteButton/DeleteButton.tsx';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import type { TargetFormProperties } from './TargetForm.tsx';

type TargetButtonsProperties = Readonly<
  Pick<TargetFormProperties, 'onDelete' | 'onCancel'> & { save: string }
>;

export function TargetButtons({ save, onDelete, onCancel }: TargetButtonsProperties) {
  return (
    <FormButtons
      save={save}
      onCancel={onCancel}
      extra={
        onDelete && (
          <DeleteButton
            hasLabel
            label="Delete target"
            warning="Delete this target? Months before this one keep it, and money already assigned stays."
            onConfirm={onDelete}
          />
        )
      }
    />
  );
}
