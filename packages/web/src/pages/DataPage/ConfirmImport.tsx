import { required } from '@budget/core';
import { ConfirmPanel } from '#src/components/ConfirmPanel/ConfirmPanel.tsx';
import type { useDataPage } from './useDataPage.ts';

type ConfirmImportProperties = Readonly<Pick<ReturnType<typeof useDataPage>, 'confirming' | 'importData' | 'file' | 'setConfirming'>>;

export function ConfirmImport({ confirming, importData, file, setConfirming }: ConfirmImportProperties) {
  return (
    <ConfirmPanel
      open={confirming}
      title="Replace everything here?"
      confirmText="Replace everything"
      cancelText="Keep what’s here"
      danger
      onConfirm={() => {
        importData.mutate(required(file));
      }}
      onClose={() => {
        setConfirming(false);
      }}
    >
      Everything in this copy of the app is replaced by {file?.name}. This can’t be undone, so export this copy first if you might want it
      back.
    </ConfirmPanel>
  );
}
