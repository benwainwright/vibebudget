import type { Choice } from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { LeftAmount } from '#src/components/domain/money/LeftAmount.tsx';
import { Muted } from '#src/components/core/Muted.tsx';

export function ChosenCategory({ chosen }: Readonly<{ chosen: Choice | undefined }>) {
  return (
    <>
      {chosen ? chosen.name : <Muted>Choose category</Muted>}
      {chosen && chosen.available !== null && (
        <Muted small>
          {' '}
          · <LeftAmount available={chosen.available} needs={chosen.needs} /> left
        </Muted>
      )}
    </>
  );
}
