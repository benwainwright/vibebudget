import { Button } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { toDecimalString } from '@budget/core';
import type { Part } from '../HandEntryForm.tsx';
import type { useHandEntryForm } from '../useHandEntryForm.ts';

const emptyPart = (): Part => ({ categoryId: null, amount: '', payee: '' });

type AddPartButtonProperties = Readonly<
  Pick<ReturnType<typeof useHandEntryForm>, 'setParts' | 'isSplitting' | 'parts' | 'categoryId' | 'total'>
>;

export function AddPartButton({ setParts, isSplitting, parts, categoryId, total }: AddPartButtonProperties) {
  return (
    <Button
      icon={<PlusOutlined aria-hidden />}
      onClick={() => {
        setParts(
          isSplitting
            ? [...parts, emptyPart()]
            : [{ categoryId, amount: total === null ? '' : toDecimalString(total), payee: '' }, emptyPart()],
        );
      }}
    >
      {isSplitting ? 'Add another part' : 'Split between categories or payees'}
    </Button>
  );
}
