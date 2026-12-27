import { FormPage } from '#src/components/core/FormPage.tsx';
import { ConfirmImport } from './ConfirmImport.tsx';
import { ImportCard } from './ImportCard.tsx';

import { ExportCard } from './ExportCard.tsx';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';
import { HowThisWorks } from '#src/components/core/HowThisWorks/HowThisWorks.tsx';

import { useDataPage } from './useDataPage.ts';

export function DataPage() {
  const {
    problem,
    askToImport,
    file,
    setFile,
    confirming,
    setConfirming,
    imports,
    exportData,
    importData,
  } = useDataPage();

  return (
    <FormPage>
      <PageHeader title="Import and export" />
      <HowThisWorks>
        Move everything to another copy of this app, such as from your computer to the web:
        accounts, transactions with their notes and tags, categories, budgets, targets, rules and
        scheduled payments.
      </HowThisWorks>

      <ExportCard exportData={exportData} />

      <ImportCard
        imports={imports}
        setFile={setFile}
        file={file}
        importData={importData}
        askToImport={askToImport}
        problem={problem}
      />

      <ConfirmImport
        confirming={confirming}
        importData={importData}
        file={file}
        setConfirming={setConfirming}
      />
    </FormPage>
  );
}
