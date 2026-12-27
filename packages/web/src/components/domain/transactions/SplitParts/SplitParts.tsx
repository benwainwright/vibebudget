import { PlusOutlined } from '@ant-design/icons';
import type { Account } from '@budget/core';
import { Button, Flex } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { withAnotherPart, type Part, type PartProblems, type PartsInput } from './parts.ts';
import { SplitPart } from './SplitPart.tsx';

export interface SplitPartsProperties extends PartsInput {
  readonly problems: readonly (PartProblems | undefined)[];
  readonly onChange: (parts: Part[]) => void;
  readonly fewest: number;
  readonly note?: string;
  readonly payee?: string;
  readonly transferAccounts?: readonly Account[];
}

export function SplitParts(properties: SplitPartsProperties) {
  const { parts, onChange, note = 'The last part takes what’s left.' } = properties;
  return (
    <Flex vertical gap={12}>
      {parts.map((part, index) => (
        <SplitPart key={index} {...properties} part={part} index={index} />
      ))}
      <Muted small>{note}</Muted>
      <Button
        block
        icon={<PlusOutlined aria-hidden />}
        onClick={() => {
          onChange(withAnotherPart(parts));
        }}
      >
        Add part
      </Button>
    </Flex>
  );
}
