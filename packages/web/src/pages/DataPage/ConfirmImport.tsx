import { requirePresent } from '@budget/core';
import { ConfirmPanel } from '#src/components/core/ConfirmPanel/ConfirmPanel.tsx';
import type { useDataPage } from './useDataPage.ts';

type ConfirmImportProperties = Readonly<Pick<ReturnType<typeof useDataPage>, 'confirming' | 'importData' | 'file' | 'setConfirming'>>;

export function ConfirmImport({ confirming, importData, file, setConfirming }: ConfirmImportProperties) {
  return (
    <ConfirmPanel
      open={confirming}
      title="Replace everything here?"
      confirmText="Replace everything"
      danger
      onConfirm={() => {
        importData.mutate(requirePresent(file));
      }}
      onClose={() => {
        setConfirming(false);
      }}
    >
      Everything in this copy of the app is replaced by {file?.name}. Export this copy first if you might want it back. This can’t be
      undone.
    </ConfirmPanel>
  );
}
