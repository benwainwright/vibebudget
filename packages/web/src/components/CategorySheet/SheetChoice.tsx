import type { Choice } from '#src/components/CategorySelect/category-choice.ts';
import { GroupHeading } from '#src/components/GroupHeading.tsx';
import { LeftAmount } from '#src/components/LeftAmount.tsx';

interface SheetChoiceProperties {
  readonly before: string | undefined;
  readonly choice: Choice;
  readonly isChosen: boolean;
  readonly onPick: (choice: Choice) => void;
}

export function SheetChoice({ before, choice, isChosen, onPick }: SheetChoiceProperties) {
  return (
    <div>
      <GroupHeading before={before} group={choice.group} />
      <button
        type="button"
        role="option"
        aria-selected={isChosen}
        className="picker-option"
        onClick={() => {
          onPick(choice);
        }}
      >
        <span>{choice.name}</span>
        {choice.available !== null && <LeftAmount available={choice.available} needs={choice.needs} />}
      </button>
    </div>
  );
}
