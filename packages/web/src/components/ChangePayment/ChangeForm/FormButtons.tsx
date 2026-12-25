import { Button } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import type { ChangeFormProperties } from './change-form-types.ts';
import { isChanged } from './is-changed.ts';
import type { useChangeForm } from './useChangeForm.ts';

type FormButtonsProperties = Readonly<
  Pick<ReturnType<typeof useChangeForm>, 'setLines' | 'lines' | 'isSplit' | 'isValid' | 'finish'> & Pick<ChangeFormProperties, 'payment'>
>;

export function FormButtons({ setLines, lines, isSplit, isValid, finish, payment }: FormButtonsProperties) {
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
      <Button block type="primary" size="large" htmlType="submit" disabled={!isValid}>
        Save for this payment
      </Button>
      {isChanged(payment) && (
        <Button
          block
          type="text"
          onClick={() => {
            finish(null);
          }}
        >
          Put back as scheduled
        </Button>
      )}
    </>
  );
}
