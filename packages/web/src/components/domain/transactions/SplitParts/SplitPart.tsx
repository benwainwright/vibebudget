import { Flex } from 'antd';
import { CategorySelect } from '#src/components/domain/categories/CategorySelect/CategorySelect.tsx';
import type { Part } from './parts.ts';
import { PartDetails } from './PartDetails.tsx';
import styles from './SplitParts.module.css';
import type { SplitPartsProperties } from './SplitParts.tsx';

export interface SplitPartProperties extends SplitPartsProperties {
  readonly part: Part;
  readonly index: number;
}

export function SplitPart(properties: SplitPartProperties) {
  const { part, index, parts, problems, onChange, transferAccounts } = properties;
  const number = String(index + 1);
  const change = (patch: Partial<Part>) => {
    onChange(parts.map((other, at) => (at === index ? { ...other, ...patch } : other)));
  };
  return (
    <Flex
      vertical
      gap={8}
      role="group"
      aria-label={`Part ${number}`}
      className={styles['part']}
      data-testid={`part-${number}`}
    >
      <CategorySelect
        label={`Category ${number}`}
        isRequired
        value={part.choice}
        transferAccounts={transferAccounts}
        error={problems.at(index)?.category}
        onChange={(choice) => {
          change({ choice });
        }}
      />
      <PartDetails {...properties} change={change} />
    </Flex>
  );
}
