import { FileField } from '#src/components/FileField/FileField.tsx';
import type { useDataPage } from './useDataPage.ts';

type ExportFileProperties = Readonly<Pick<ReturnType<typeof useDataPage>, 'imports' | 'file' | 'setFile'>>;

export function ExportFile({ imports, file, setFile }: ExportFileProperties) {
  return (
    <FileField
      key={imports}
      label="Export file"
      description="Choose a budget-….json file"
      accept="application/json,.json"
      file={file}
      onChoose={setFile}
    />
  );
}
