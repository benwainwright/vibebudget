import { ConfirmImport } from './ConfirmImport.tsx';
import { RelinkCard } from './RelinkCard.tsx';
import { ImportCard } from './ImportCard.tsx';

import { ExportCard } from './ExportCard.tsx';
import { Flex } from 'antd';
import { PageHeader } from '#src/components/PageHeader/PageHeader.tsx';
import { Muted } from '#src/components/Muted.tsx';

import { useDataPage } from './useDataPage.ts';

export function DataPage() {
  const { file, setFile, confirming, setConfirming, imports, exportData, importData } = useDataPage();

  return (
    <Flex vertical gap={16} style={{ maxWidth: 720 }}>
      <PageHeader title="Import and export" />
      <Muted>
        Move everything to another copy of this app, such as from your computer to the web: accounts, transactions with their notes and
        tags, categories, budgets, targets, rules and scheduled transactions.
      </Muted>

      <ExportCard exportData={exportData} />

      <ImportCard imports={imports} setFile={setFile} file={file} importData={importData} setConfirming={setConfirming} />

      <RelinkCard />

      <ConfirmImport confirming={confirming} importData={importData} file={file} setConfirming={setConfirming} />
    </Flex>
  );
}
