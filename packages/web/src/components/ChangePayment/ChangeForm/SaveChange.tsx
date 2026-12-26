import { PlusOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { FormButtons } from '#src/components/FormButtons/FormButtons.tsx';
import type { ChangeFormProperties } from './change-form-types.ts';
import { isChanged } from './is-changed.ts';
import type { useChangeForm } from './useChangeForm.ts';

type SaveChangeProperties = Readonly<
  Pick<ReturnType<typeof useChangeForm>, 'setLines' | 'lines' | 'isSplit' | 'isValid' | 'finish'> & ChangeFormProperties
>;

export function SaveChange({ setLines, lines, isSplit, isValid, finish, payment, onDone }: SaveChangeProperties) {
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
  return (
    <>
      <Button
        block
        icon={<PlusOutlined aria-hidden />}
        onClick={() => {
          setLines([...lines, { categoryId: null, amount: '' }]);
        }}
      >
        {isSplit ? 'Add another part' : 'Split it'}
      </Button>
      <FormButtons save="Save for this payment" onCancel={onDone} isDisabled={!isValid} extra={putBack} />
    </>
  );
}
