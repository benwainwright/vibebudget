import { Button } from 'antd';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import type { ChangeFormProperties } from './change-form-types.ts';
import { isChanged } from './is-changed.ts';
import type { useChangeForm } from './useChangeForm.ts';

type SaveChangeProperties = Readonly<Pick<ReturnType<typeof useChangeForm>, 'finish' | 'entered'> & ChangeFormProperties>;

export function SaveChange({ finish, entered, payment, onDone }: SaveChangeProperties) {
  const putBack = isChanged(payment) && (
    <Button
      type="text"
      onClick={() => {
        finish(null);
      }}
    >
      Put back as scheduled
    </Button>
  );
  return <FormButtons save="Save" entered={entered} onCancel={onDone} extra={putBack} />;
}
