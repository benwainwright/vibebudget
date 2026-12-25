import type { Minor } from '@budget/core';
import { Flex } from 'antd';
import type { ReactNode } from 'react';
import { Amount } from '../ui.tsx';

export interface CategoryChoice {
  id: string;
  name: string;
  /** The heading it's listed under, along with those next to it with the same one. */
  group: string;
  available: Minor;
  /** What choosing it would mean, shown under its name. */
  note?: ReactNode;
  /** Whether choosing it is worth a warning. */
  warn?: boolean;
}

/** Categories to tap in a panel, under their groups' names, each with what it has available. */
export function CategoryChoices<T extends CategoryChoice>({
  label,
  choices,
  disabled,
  onChoose,
}: {
  /** What choosing one does, such as "Take it from". */
  label: string;
  choices: T[];
  disabled?: boolean;
  onChoose: (choice: T) => void;
}) {
  return (
    <div role="list" aria-label={label} className="cover-sources">
      {choices.map((choice, index) => (
        <div key={choice.id} role="listitem">
          {choices[index - 1]?.group !== choice.group && <div className="picker-group">{choice.group}</div>}
          <button
            type="button"
            className={choice.warn ? 'picker-option picker-option-risk' : 'picker-option'}
            disabled={disabled}
            aria-label={`${label} ${choice.name}`}
            aria-describedby={choice.note ? `note-${choice.id}` : undefined}
            onClick={() => {
              onChoose(choice);
            }}
          >
            <Flex vertical align="start" gap={2} style={{ textAlign: 'left' }}>
              <span>{choice.name}</span>
              {choice.note && <span id={`note-${choice.id}`}>{choice.note}</span>}
            </Flex>
            <Amount value={choice.available} />
          </button>
        </div>
      ))}
    </div>
  );
}
