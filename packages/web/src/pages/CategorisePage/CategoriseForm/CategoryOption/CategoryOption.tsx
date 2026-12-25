import { Flex } from 'antd';
import { Amount } from '../../../../components/Amount/Amount.tsx';
import { LeftNote } from '../../LeftNote/LeftNote.tsx';
import type { CategoryOptionDetails } from '../category-options.ts';

interface CategoryOptionProperties {
  readonly option: CategoryOptionDetails;
  readonly onChoose: () => void;
}

export function CategoryOption({ option: { id, name, available, left, risk }, onChoose }: CategoryOptionProperties) {
  const isWarn = left < 0 || Boolean(risk?.atRisk);
  return (
    <button
      type="button"
      className={isWarn ? 'picker-option picker-option-risk' : 'picker-option'}
      aria-label={`Put it in ${name}`}
      aria-describedby={`left-${id}`}
      onClick={onChoose}
    >
      <Flex vertical align="start" gap={2} style={{ textAlign: 'left' }}>
        <span>{name}</span>
        <span id={`left-${id}`}>
          <LeftNote left={left} risk={risk} />
        </span>
      </Flex>
      <Amount value={available} />
    </button>
  );
}
