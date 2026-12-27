import { PlusOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { SplitParts } from '#src/components/domain/transactions/SplitParts/SplitParts.tsx';
import { startSplit } from '#src/components/domain/transactions/SplitParts/parts.ts';
import type { useChangeForm } from './useChangeForm.ts';

type PaymentSplitProperties = Readonly<
  Pick<ReturnType<typeof useChangeForm>, 'parts' | 'setParts' | 'size' | 'shownParts' | 'usual'>
>;

export function PaymentSplit({ parts, setParts, size, shownParts, usual }: PaymentSplitProperties) {
  return parts.length > 0 ? (
    <SplitParts
      parts={parts}
      onChange={(next) => {
        setParts(next.length > 1 ? next : []);
      }}
      total={size}
      problems={shownParts}
      fewest={1}
      note="The last part takes what’s left. If the payment comes to a different amount, the difference goes there too."
    />
  ) : (
    <Button
      block
      icon={<PlusOutlined aria-hidden />}
      onClick={() => {
        setParts(startSplit(usual.categoryId));
      }}
    >
      Split it
    </Button>
  );
}
