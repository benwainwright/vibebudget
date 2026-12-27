import type { Choice } from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { GroupHeading } from '#src/components/domain/categories/GroupHeading.tsx';
import { SheetChoice } from './SheetChoice.tsx';

interface SheetGroupProperties {
  readonly name: string;
  readonly choices: readonly Choice[];
  readonly isFirst: boolean;
  readonly chosen: string | null;
  readonly stop: string | undefined;
  readonly onReach: (id: string) => void;
  readonly onPick: (choice: Choice) => void;
}

export function SheetGroup({
  name,
  choices,
  isFirst,
  chosen,
  stop,
  onReach,
  onPick,
}: SheetGroupProperties) {
  return (
    <div role="group" aria-label={name === '' ? 'General' : name}>
      <div aria-hidden>
        <GroupHeading before={isFirst ? undefined : ''} group={name} />
      </div>
      {choices.map((choice) => (
        <SheetChoice
          key={choice.id}
          choice={choice}
          isChosen={choice.id === chosen}
          isStop={choice.id === stop}
          onReach={onReach}
          onPick={onPick}
        />
      ))}
    </div>
  );
}
