import { Flex, Button } from 'antd';
import { TextField } from '../../../components/TextField.tsx';
import { toDecimalString } from '@budget/core';
import { DeleteOutlined } from '@ant-design/icons';
import type { Part } from './types.ts';
import type { HandEntry } from './useHandEntryForm.ts';

interface PartAmountProperties extends Pick<HandEntry, 'changePart' | 'left' | 'show' | 'problems' | 'removePart' | 'pairing'> {
  readonly index: number;
  readonly part: Part;
}

export function PartAmount({ changePart, left, show, problems, removePart, pairing, index, part }: Readonly<PartAmountProperties>) {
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
            removePart(index);
          }}
        />
      )}
    </Flex>
  );
}
