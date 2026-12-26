import { FileField } from '#src/components/FileField/FileField.tsx';
import type { useStatementForm } from './useStatementForm.ts';

type ExportFieldProperties = Readonly<Pick<ReturnType<typeof useStatementForm>, 'file' | 'setFile'>>;

export function ExportField({ file, setFile }: ExportFieldProperties) {
  return <FileField label="Monzo export" description="Choose the .csv file" accept="text/csv,.csv" file={file} onChoose={setFile} />;
}
