import { FileField } from '#src/components/core/FileField/FileField.tsx';
import type { useStatementForm } from './useStatementForm.ts';

interface ExportFieldProperties extends Readonly<
  Pick<ReturnType<typeof useStatementForm>, 'file' | 'setFile'>
> {
  readonly error: string | undefined;
}

export function ExportField({ file, setFile, error }: ExportFieldProperties) {
  return (
    <FileField
      label="Monzo export"
      description="Choose the .csv file"
      accept="text/csv,.csv"
      file={file}
      onChoose={setFile}
      error={error}
    />
  );
}
