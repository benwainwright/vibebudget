import { Flex, Typography } from 'antd';
import { PartCard } from '../PartCard/PartCard.tsx';
import type { useHandEntryForm } from '../useHandEntryForm.ts';
import type { Properties } from '../HandEntryForm.tsx';

type SplitPartsProperties = Readonly<
  Pick<ReturnType<typeof useHandEntryForm>, 'parts' | 'changePart' | 'direction' | 'show' | 'problems' | 'left' | 'setParts' | 'payee'> &
    Pick<Properties, 'pairing'>
>;

export function SplitParts({ parts, changePart, direction, show, problems, left, setParts, payee, pairing }: SplitPartsProperties) {
  return (
    <Flex vertical gap={12}>
      <Typography.Text strong>Split between</Typography.Text>
      {parts.map((part, index) => (
        <PartCard
          key={index}
          changePart={changePart}
          direction={direction}
          show={show}
          problems={problems}
          left={left}
          setParts={setParts}
          parts={parts}
          payee={payee}
          pairing={pairing}
          index={index}
          part={part}
        />
      ))}
      <Typography.Text type={problems.left ? 'danger' : 'secondary'} data-testid="split-left">
        {problems.left ?? 'The parts add up'}
      </Typography.Text>
    </Flex>
  );
}
