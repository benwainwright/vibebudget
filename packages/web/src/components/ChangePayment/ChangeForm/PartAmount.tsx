import { Flex, Button } from 'antd';
import { TextField } from '#src/components/TextField.tsx';
import { CloseOutlined } from '@ant-design/icons';
import type { Line } from './change-form-types.ts';
import type { useChangeForm } from './useChangeForm.ts';

interface PartAmountProperties extends Pick<ReturnType<typeof useChangeForm>, 'change' | 'sizes' | 'setLines' | 'lines'> {
  readonly index: number;
  readonly line: Line;
}

export function PartAmount({ change, sizes, setLines, lines, index, line }: Readonly<PartAmountProperties>) {
  return (
    <Flex gap={8} align="flex-end">
      <TextField
        label={`Part ${String(index + 1)} amount`}
        inputMode="decimal"
        value={line.amount}
        onChange={(amount) => {
          change(index, { amount });
        }}
        style={{ flex: 1 }}
        error={line.amount.trim() !== '' && sizes.at(index) === null ? 'Not a number' : undefined}
      />
      <Button
        icon={<CloseOutlined aria-hidden />}
        aria-label={`Remove part ${String(index + 1)}`}
        onClick={() => {
          setLines(lines.filter((_item, position) => position !== index));
        }}
      />
    </Flex>
  );
}
