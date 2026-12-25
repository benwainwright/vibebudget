import { TextField } from '../../TextField/TextField.tsx';
import { Button } from 'antd';
import { CloseOutlined } from '@ant-design/icons';
import type { Line } from '../SplitEditor.tsx';
import type { useSplitEditor } from '../useSplitEditor.ts';

interface SplitAmountProperties extends Pick<ReturnType<typeof useSplitEditor>, 'parsed' | 'change' | 'lines' | 'setLines'> {
  readonly index: number;
  readonly line: Line;
}

export function SplitAmount({ parsed, change, lines, setLines, index, line }: Readonly<SplitAmountProperties>) {
  return (
    <>
      <TextField
        label={`Amount ${String(index + 1)}`}
        value={line.amount}
        inputMode="decimal"
        width={110}
        error={parsed.at(index) === null ? 'Not a number' : undefined}
        onChange={(amount) => {
          change(index, { amount });
        }}
      />
      <Button
        type="text"
        icon={<CloseOutlined aria-hidden />}
        aria-label={`Remove part ${String(index + 1)}`}
        disabled={lines.length <= 2}
        onClick={() => {
          setLines(lines.filter((_item, position) => position !== index));
        }}
      />
    </>
  );
}
