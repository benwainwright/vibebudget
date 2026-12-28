import { Button } from 'antd';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import type { EditTransactionFormProperties } from './EditTransactionForm.tsx';
import type { useEditTransactionForm } from './useEditTransactionForm.ts';

type EditButtonsProperties = Readonly<
  Pick<ReturnType<typeof useEditTransactionForm>, 'isKeptByBank' | 'entered'> & Pick<EditTransactionFormProperties, 'onDelete' | 'onDone'>
>;

export function EditButtons({ isKeptByBank, entered, onDelete, onDone }: EditButtonsProperties) {
  const deleting = (
    <Button danger onClick={onDelete}>
      Delete
    </Button>
  );
  return <FormButtons save="Save" entered={entered} onCancel={onDone} extra={!isKeptByBank && deleting} />;
}
