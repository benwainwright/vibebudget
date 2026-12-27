import { formatMonth } from '@budget/core';
import { Muted } from '#src/components/core/Muted.tsx';
import type { TargetFormProperties } from './TargetForm.tsx';

type StartNoteProperties = Readonly<Pick<TargetFormProperties, 'month' | 'rule' | 'setHere'>>;

export function StartNote({ month, rule, setHere }: StartNoteProperties) {
  return (
    <Muted small>
      {rule === null || setHere
        ? `Applies from ${formatMonth(month)} until a later month sets another.`
        : `Carried on from an earlier month. Saving applies from ${formatMonth(month)} on.`}
    </Muted>
  );
}
