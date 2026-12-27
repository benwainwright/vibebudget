import type { SubmitEvent } from 'react';
import { ENTER_NAME } from '#src/lib/problem-texts.ts';
import { useProblems } from '#src/lib/useProblems.ts';
import type { NameFormProperties } from './NameForm.tsx';

export function useNameForm({ name, onSubmit, onClose }: Pick<NameFormProperties, 'name' | 'onSubmit' | 'onClose'>) {
  const trimmed = name.trim();
  const { problems, show, isRight } = useProblems({ name: trimmed === '' ? ENTER_NAME : undefined });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!isRight()) {
      return;
    }
    onClose();
    onSubmit(trimmed);
  };
  return { error: show(problems.name), submit };
}
