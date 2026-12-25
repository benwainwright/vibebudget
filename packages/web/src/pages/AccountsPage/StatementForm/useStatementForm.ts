import { useQueryClient, useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { packFile } from '../../DataPage/export-file.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { notifyError } from '../../../notify/notify.ts';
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
  return { file, setFile, potMoves, setPotMoves, fill };
}
