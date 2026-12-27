import { useProblems } from '#src/lib/useProblems.ts';
import { datePartOf } from '@budget/core';
import { type QueryClient, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { notifyError, notifySuccess } from '#src/notify/notify.ts';
import { download, packFile } from './export-file.ts';

async function exportEverything() {
  const data = await unwrap(client.export.$get());
  download.save(JSON.stringify(data), `budget-${datePartOf(data.exportedAt)}.json`);
  return data.tables.transactions.length;
}

async function importEverything(file: File) {
  const { body, type } = await packFile(file);
  return unwrap(
    client.import.$post(undefined, { init: { body, headers: { 'content-type': type } } }),
  );
}

const importMutation = (queryClient: QueryClient, onImported: () => void) => ({
  mutationFn: importEverything,
  onSuccess: async (summary: Awaited<ReturnType<typeof importEverything>>) => {
    onImported();
    notifySuccess(
      `Imported ${String(summary.transactions)} transactions in ${String(summary.accounts)} accounts`,
    );
    await queryClient.invalidateQueries();
  },
  onError: notifyError,
});

export function useDataPage() {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [imports, setImports] = useState(0);
  const exportData = useMutation({
    mutationFn: exportEverything,
    onSuccess: (count) => {
      notifySuccess(`Exported ${String(count)} transactions`);
    },
    onError: notifyError,
  });
  const forgetFile = () => {
    setFile(null);
    setImports((count) => count + 1);
  };
  const importData = useMutation(importMutation(queryClient, forgetFile));
  const { problems, show, isRight } = useProblems({
    file: file === null ? 'Choose a file' : undefined,
  });
  const askToImport = () => {
    if (isRight()) {
      setConfirming(true);
    }
  };
  return {
    problem: show(problems.file),
    askToImport,
    file,
    setFile,
    confirming,
    setConfirming,
    imports,
    exportData,
    importData,
  };
}
