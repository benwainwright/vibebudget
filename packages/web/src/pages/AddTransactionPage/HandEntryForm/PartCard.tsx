import { Card, Flex } from 'antd';
import { CategoryPicker } from '../../../components/CategoryPicker/CategoryPicker.tsx';
import { PartAmount } from './PartAmount.tsx';
import { PartPayee } from './PartPayee.tsx';
import type { Part } from './types.ts';
import type { HandEntry } from './useHandEntryForm.ts';

interface PartCardProperties extends HandEntry {
  readonly index: number;
  readonly part: Part;
}

export function PartCard(entry: Readonly<PartCardProperties>) {
  const { index, part, changePart, direction, show, problems } = entry;
  return (
    <Card size="small" data-testid={`part-${String(index + 1)}`}>
      <Flex vertical gap={12}>
        <CategoryPicker
          label={`Category for part ${String(index + 1)}`}
          value={part.categoryId}
          onChange={(categoryId) => {
            changePart(index, { categoryId });
          }}
          income={direction === 'in'}
          error={show(problems.parts.at(index)?.category)}
        />
        <PartAmount {...entry} />
        <PartPayee {...entry} />
      </Flex>
    </Card>
  );
}
