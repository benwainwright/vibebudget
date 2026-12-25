import { Flex, Button } from 'antd';
import { TextField } from '../../../../components/TextField/TextField.tsx';
import { toDecimalString } from '@budget/core';
import { DeleteOutlined } from '@ant-design/icons';
import type { Part, Properties } from '../HandEntryForm.tsx';
import type { useHandEntryForm } from '../useHandEntryForm.ts';

interface PartAmountProperties
  extends
    Pick<ReturnType<typeof useHandEntryForm>, 'changePart' | 'left' | 'show' | 'problems' | 'setParts' | 'parts'>,
    Pick<Properties, 'pairing'> {
  readonly index: number;
  readonly part: Part;
}

export function PartAmount({ changePart, left, show, problems, setParts, parts, pairing, index, part }: Readonly<PartAmountProperties>) {
  return (
    <Flex gap={8} align="flex-end">
      <div style={{ flex: 1 }}>
        <TextField
          label={`Amount for part ${String(index + 1)}`}
          value={part.amount}
          onChange={(value) => {
            changePart(index, { amount: value });
          }}
          inputMode="decimal"
          placeholder={left > 0 ? toDecimalString(left) : '0.00'}
          error={show(problems.parts.at(index)?.amount)}
        />
      </div>
      {!pairing && (
        <Button
          aria-label={`Remove part ${String(index + 1)}`}
          icon={<DeleteOutlined aria-hidden />}
          onClick={() => {
            setParts(parts.length <= 2 ? [] : parts.filter((_item, at) => at !== index));
          }}
        />
      )}
    </Flex>
  );
}
