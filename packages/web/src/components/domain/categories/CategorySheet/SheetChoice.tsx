import type { Choice } from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { LeftAmount } from '#src/components/domain/money/LeftAmount.tsx';

interface SheetChoiceProperties {
  readonly choice: Choice;
  readonly isChosen: boolean;
  readonly isStop: boolean;
  readonly onReach: (id: string) => void;
  readonly onPick: (choice: Choice) => void;
}

export function SheetChoice({ choice, isChosen, isStop, onReach, onPick }: SheetChoiceProperties) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={isChosen}
      tabIndex={isStop ? 0 : -1}
      className="picker-option"
      onFocus={() => {
        onReach(choice.id);
      }}
      onClick={() => {
        onPick(choice);
      }}
    >
      <span>{choice.name}</span>
      {choice.available !== null && (
        <LeftAmount available={choice.available} needs={choice.needs} />
      )}
    </button>
  );
}
