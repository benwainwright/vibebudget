import { PickerOption } from './PickerOption.tsx';
import { GroupHeading } from '#src/components/domain/categories/GroupHeading.tsx';
import type { Minor } from '@budget/core';
import type { ReactNode } from 'react';

export interface CategoryChoice {
  id: string;
  name: string;
  group: string;
  available: Minor;
  needs?: Minor;
  note?: ReactNode;
  warn?: boolean;
}

interface CategoryChoicesProperties<Value extends CategoryChoice> {
  readonly label: string;
  readonly choices: Value[];
  readonly disabled?: boolean;
  readonly onChoose: (choice: Value) => void;
}

export function CategoryChoices<Value extends CategoryChoice>({ label, choices, disabled, onChoose }: CategoryChoicesProperties<Value>) {
  return (
    <div role="list" aria-label={label} className="cover-sources">
      {choices.map((choice, index) => (
        <div key={choice.id} role="listitem">
          <GroupHeading before={choices[index - 1]?.group} group={choice.group} />
          <PickerOption
            action={label}
            name={choice.name}
            note={choice.note}
            warn={choice.warn === true}
            available={choice.available}
            needs={choice.needs ?? 0}
            disabled={disabled}
            onChoose={() => {
              onChoose(choice);
            }}
          />
        </div>
      ))}
    </div>
  );
}
