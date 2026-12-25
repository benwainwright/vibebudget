import { Flex, Button } from 'antd';
import type { useSplitEditor } from '../useSplitEditor.ts';
import type { Properties } from '../SplitEditor.tsx';

type SplitButtonsProperties = Readonly<Pick<ReturnType<typeof useSplitEditor>, 'isValid'> & Pick<Properties, 'transaction' | 'onSave'>>;

export function SplitButtons({ isValid, transaction, onSave }: SplitButtonsProperties) {
  return (
    <Flex justify="end" gap={8}>
      {transaction.splits.length > 0 && (
        <Button
          type="text"
          onClick={() => {
            onSave([]);
          }}
        >
          Undo split
        </Button>
      )}
      <Button type="primary" htmlType="submit" disabled={!isValid}>
        Save split
      </Button>
    </Flex>
  );
}
