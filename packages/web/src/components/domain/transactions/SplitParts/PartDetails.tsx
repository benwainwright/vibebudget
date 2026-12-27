import { Flex } from 'antd';
import { isTransferChoice } from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { PayeeField } from '#src/components/domain/transactions/PayeeField/PayeeField.tsx';
import { DeletePart } from './DeletePart.tsx';
import { PartAmount } from './PartAmount.tsx';
import type { Part } from './parts.ts';
import type { SplitPartProperties } from './SplitPart.tsx';

interface PartDetailsProperties extends SplitPartProperties {
  readonly change: (patch: Partial<Part>) => void;
}

export function PartDetails({ part, index, payee, change, ...split }: PartDetailsProperties) {
  const isWithPayee = payee !== undefined && !isTransferChoice(part.choice);
  return (
    <Flex gap={8} align="flex-start">
      {isWithPayee && (
        <PayeeField
          label={`Payee ${String(index + 1)}`}
          placeholder={payee || 'The same as above'}
          value={part.payee}
          style={{ flex: 1, minWidth: 0 }}
          onChange={(name) => {
            change({ payee: name });
          }}
        />
      )}
      <PartAmount
        {...split}
        index={index}
        onAmount={(amount) => {
          change({ amount });
        }}
      />
      {split.parts.length > split.fewest && <DeletePart {...split} index={index} />}
    </Flex>
  );
}
