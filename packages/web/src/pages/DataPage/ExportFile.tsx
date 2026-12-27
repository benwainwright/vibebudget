import { FileField } from '#src/components/core/FileField/FileField.tsx';
import type { useDataPage } from './useDataPage.ts';

type ExportFileProperties = Readonly<
  Pick<ReturnType<typeof useDataPage>, 'imports' | 'file' | 'setFile' | 'problem'>
>;

export function ExportFile({ imports, file, setFile, problem }: ExportFileProperties) {
  return (
    <FileField
      key={imports}
      label="Export file"
      description="Choose a budget-….json file"
      accept="application/json,.json"
      file={file}
      onChoose={setFile}
      error={problem}
    />
  );
}
