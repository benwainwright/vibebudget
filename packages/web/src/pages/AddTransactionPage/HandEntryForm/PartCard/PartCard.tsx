import { Card, Flex } from 'antd';
import { CategoryPicker } from '../../../../components/CategoryPicker/CategoryPicker.tsx';
import { PartAmount } from '../PartAmount/PartAmount.tsx';
import { PartPayee } from '../PartPayee/PartPayee.tsx';
import type { Part, Properties } from '../HandEntryForm.tsx';
import type { useHandEntryForm } from '../useHandEntryForm.ts';

interface PartCardProperties
  extends
    Pick<ReturnType<typeof useHandEntryForm>, 'changePart' | 'direction' | 'show' | 'problems' | 'left' | 'setParts' | 'parts' | 'payee'>,
    Pick<Properties, 'pairing'> {
  readonly index: number;
  readonly part: Part;
}

export function PartCard({
  changePart,
  direction,
  show,
  problems,
  left,
  setParts,
  parts,
  payee,
  pairing,
  index,
  part,
}: Readonly<PartCardProperties>) {
  return (
    <Card size="small" data-testid={`part-${String(index + 1)}`}>
      <Flex vertical gap={12}>
        <CategoryPicker
          label={`Category for part ${String(index + 1)}`}
          value={part.categoryId}
          onChange={(id) => {
            changePart(index, { categoryId: id });
          }}
          income={direction === 'in'}
          error={show(problems.parts.at(index)?.category)}
        />
        <PartAmount
          changePart={changePart}
          left={left}
          show={show}
          problems={problems}
          setParts={setParts}
          parts={parts}
          pairing={pairing}
          index={index}
          part={part}
        />
        <PartPayee changePart={changePart} payee={payee} index={index} part={part} />
      </Flex>
    </Card>
  );
}
