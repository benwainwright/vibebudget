import { Field } from '../../../../components/Field/Field.tsx';
import type { useStatementForm } from '../useStatementForm.ts';

type ExportFieldProperties = Readonly<Pick<ReturnType<typeof useStatementForm>, 'setFile'>>;

export function ExportField({ setFile }: ExportFieldProperties) {
  return (
    <Field label="Monzo export" description="Choose the .csv file">
      {(id) => (
        <input
          id={id}
          type="file"
          accept="text/csv,.csv"
          onChange={(event) => {
            setFile((event.currentTarget.files as FileList).item(0));
          }}
        />
      )}
    </Field>
  );
}
