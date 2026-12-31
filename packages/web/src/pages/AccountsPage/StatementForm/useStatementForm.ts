import { requirePresent } from '@budget/core';
import { useProblems } from '#src/lib/useProblems.ts';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import { packFile } from '#src/pages/DataPage/export-file.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { notifyError } from '#src/notify/notify.ts';
import type { StatementFormProperties } from './StatementForm.tsx';

type UseStatementFormInput = Readonly<Pick<StatementFormProperties, 'account'>>;

export function useStatementForm({ account }: UseStatementFormInput) {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [potMoves, setPotMoves] = useState(true);
  const fill = useMutation({
    mutationFn: async (chosen: File) => {
      const { body, type } = await packFile(chosen);
      return unwrap(
        client.accounts[':id'].statement.$post(
          { param: { id: account.id }, query: { potMoves: potMoves ? 'true' : 'false' } },
          { init: { body, headers: { 'content-type': type } } },
        ),
      );
    },
    onSuccess: () => queryClient.invalidateQueries(),
    onError: notifyError,
  });
  const { problems, show, isRight } = useProblems({ file: file === null ? 'Choose a file' : undefined });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (isRight()) {
      fill.mutate(requirePresent(file));
    }
  };
  return { file, setFile, potMoves, setPotMoves, fill, problems, show, submit };
}
