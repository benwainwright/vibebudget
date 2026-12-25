import styles from './ChangeForm.module.css';
import { Flex } from 'antd';
import { CategorySelect } from '#src/components/CategorySelect/CategorySelect.tsx';
import { PartAmount } from './PartAmount.tsx';
import type { Line } from './change-form-types.ts';
import type { useChangeForm } from './useChangeForm.ts';

interface PaymentPartProperties extends Pick<ReturnType<typeof useChangeForm>, 'picker' | 'change' | 'sizes' | 'setLines' | 'lines'> {
  readonly index: number;
  readonly line: Line;
}

export function PaymentPart({ picker, change, sizes, setLines, lines, index, line }: Readonly<PaymentPartProperties>) {
  return (
    <Flex vertical gap={8} className={styles['sheetPart']} data-testid={`part-${String(index)}`}>
      <CategorySelect
        {...picker}
        label={`Part ${String(index + 1)} goes to`}
        value={line.categoryId}
        onChange={(categoryId) => {
          change(index, { categoryId });
        }}
      />
      <PartAmount change={change} sizes={sizes} setLines={setLines} lines={lines} index={index} line={line} />
    </Flex>
  );
}
