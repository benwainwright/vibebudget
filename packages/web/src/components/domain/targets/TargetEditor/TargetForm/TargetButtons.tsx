import { DeleteButton } from '#src/components/core/DeleteButton/DeleteButton.tsx';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { TARGET_WARNING } from '#src/lib/target-warning.ts';
import type { TargetFormProperties } from './TargetForm.tsx';

type TargetButtonsProperties = Readonly<
  Pick<TargetFormProperties, 'onDelete' | 'onCancel'> & { save: string; entered: readonly unknown[] }
>;

export function TargetButtons({ save, entered, onDelete, onCancel }: TargetButtonsProperties) {
  return (
    <FormButtons
      save={save}
      entered={entered}
      onCancel={onCancel}
      extra={onDelete && <DeleteButton hasLabel label="Delete target" warning={TARGET_WARNING} onConfirm={onDelete} />}
    />
  );
}
