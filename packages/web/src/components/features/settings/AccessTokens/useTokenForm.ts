import { type SubmitEvent, useState } from 'react';
import { ENTER_NAME } from '#src/lib/problem-texts.ts';
import { useProblems } from '#src/lib/useProblems.ts';
import type { useAccessTokens } from './useAccessTokens.ts';

export function useTokenForm({ create }: Pick<ReturnType<typeof useAccessTokens>, 'create'>) {
  const [name, setName] = useState('');
  const [canChange, setCanChange] = useState(false);
  const { problems, show, isRight } = useProblems({ name: name.trim() === '' ? ENTER_NAME : undefined });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (isRight()) {
      create.mutate({ name: name.trim(), canChange });
    }
  };
  return { name, setName, canChange, setCanChange, problem: show(problems.name), submit };
}
