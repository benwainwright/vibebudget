import { Flex } from 'antd';
import { LeftAmount } from '#src/components/domain/money/LeftAmount.tsx';
import type { CategoryOption } from './select-options.ts';

interface OptionLineProperties {
  readonly option: CategoryOption;
}

export function OptionLine({ option: { label, available, needs } }: OptionLineProperties) {
  return (
    <Flex justify="space-between" gap={24}>
      <span>{label}</span>
      {available !== null && <LeftAmount available={available} needs={needs} />}
    </Flex>
  );
}
