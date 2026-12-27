import type { Minor } from '@budget/core';
import { Flex } from 'antd';
import type { ReactNode } from 'react';
import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import { hasContent } from '#src/lib/has-content.ts';
import { LeftAmount } from '#src/components/domain/money/LeftAmount.tsx';

interface PickerOptionProperties {
  readonly action: string;
  readonly name: string;
  readonly note?: ReactNode;
  readonly warn: boolean;
  readonly available: Minor;
  readonly needs: Minor;
  readonly disabled?: boolean | undefined;
  readonly onChoose: () => void;
}

export function PickerOption({
  action,
  name,
  note,
  warn,
  available,
  needs,
  disabled,
  onChoose,
}: PickerOptionProperties) {
  return (
    <button
      type="button"
      className={warn ? 'picker-option picker-option-risk' : 'picker-option'}
      disabled={disabled}
      onClick={onChoose}
    >
      <Flex vertical align="start" gap={2} style={{ textAlign: 'left' }}>
        <span>
          <SpokenOnly>{action} </SpokenOnly>
          {name}
        </span>
        {hasContent(note) && (
          <span>
            <SpokenOnly>, </SpokenOnly>
            {note}
          </span>
        )}
      </Flex>
      <SpokenOnly>, </SpokenOnly>
      <LeftAmount available={available} needs={needs} />
    </button>
  );
}
