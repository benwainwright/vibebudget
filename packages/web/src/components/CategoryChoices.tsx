import { GroupHeading } from '#src/components/GroupHeading.tsx';
import { hasContent } from '#src/lib/has-content.ts';
import type { Minor } from '@budget/core';
import type { ReactNode } from 'react';
import { Flex } from 'antd';
import { LeftAmount } from './LeftAmount.tsx';

export interface CategoryChoice {
  id: string;
  name: string;
  group: string;
  available: Minor;
  needs?: Minor;
  note?: ReactNode;
  warn?: boolean;
}

interface CategoryChoicesProperties<T extends CategoryChoice> {
  readonly label: string;
  readonly choices: T[];
  readonly disabled?: boolean;
  readonly onChoose: (choice: T) => void;
}

export function CategoryChoices<T extends CategoryChoice>({ label, choices, disabled, onChoose }: CategoryChoicesProperties<T>) {
  return (
    <div role="list" aria-label={label} className="cover-sources">
      {choices.map((choice, index) => (
        <div key={choice.id} role="listitem">
          <GroupHeading before={choices[index - 1]?.group} group={choice.group} />
          <button
            type="button"
            className={choice.warn === true ? 'picker-option picker-option-risk' : 'picker-option'}
            disabled={disabled}
            aria-label={`${label} ${choice.name}`}
            aria-describedby={hasContent(choice.note) ? `note-${choice.id}` : undefined}
            onClick={() => {
              onChoose(choice);
            }}
          >
            <Flex vertical align="start" gap={2} style={{ textAlign: 'left' }}>
              <span>{choice.name}</span>
              {hasContent(choice.note) && <span id={`note-${choice.id}`}>{choice.note}</span>}
            </Flex>
            <LeftAmount available={choice.available} needs={choice.needs ?? 0} />
          </button>
        </div>
      ))}
    </div>
  );
}
