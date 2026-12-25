import { Field } from '../../../components/Field/Field.tsx';
import type { useDataPage } from '../useDataPage.ts';

type ExportFileProperties = Readonly<Pick<ReturnType<typeof useDataPage>, 'imports' | 'setFile'>>;

export function ExportFile({ imports, setFile }: ExportFileProperties) {
  return (
    <Field label="Export file" description="Choose a budget-….json file">
      {(id) => (
        <input
          key={imports}
          id={id}
          type="file"
          accept="application/json,.json"
          onChange={(event) => {
            setFile((event.currentTarget.files as FileList).item(0));
          }}
        />
      )}
    </Field>
  );
}
