import type { SubmitEvent } from 'react';
import type { useAccessTokens } from './useAccessTokens.ts';
import { GIVE_A_NAME } from '#src/lib/problem-texts.ts';
import { useProblems } from '#src/lib/useProblems.ts';

export function useTokenForm({
  name,
  create,
}: Pick<ReturnType<typeof useAccessTokens>, 'name' | 'create'>) {
  const { problems, show, isRight } = useProblems({
    name: name.trim() === '' ? GIVE_A_NAME : undefined,
  });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (isRight()) {
      create.mutate();
    }
  };
  return { problem: show(problems.name), submit };
}
